import type {
  GitLabMergeRequestDC,
  GitLabNoteDC,
} from '@/shared/api/gitlab/data-contracts';
import {
  notificationDiscussions,
  notificationRequests,
  notificationUser,
  type Read,
} from '@/shared/api/gitlab/endpoints/notifications/read';
import { readReviewedFiles } from '@/shared/lib/reviewed-files/note';
import type { MergeEvent, Subscription } from '../subscription';
import { type Cursor, createdSince, trimHistory } from './cursor';
import type { Change } from './poll';

interface RequestState {
  state: string;
  sha?: string;
  draft: boolean;
  reviewers: number[];
  updated: string;
  count?: number;
  lastNote: number;
}

export interface RequestSnapshot extends Cursor {
  user?: number;
  requests: Record<number, RequestState>;
}

function systemEvent(
  note: GitLabNoteDC,
  assigned: boolean,
  fresh: boolean,
): MergeEvent | undefined {
  const body = note.body.trim();
  if (/^approved this merge request/i.test(body)) return 'approved';
  if (
    /^(?:unapproved this merge request|removed approval|reset approvals? from )/i.test(
      body,
    )
  )
    return 'unapproved';
  if (/^requested changes\b/i.test(body)) return 'changes';
  if (/^(?:re-requested review|requested a new review) from /i.test(body))
    return 'requested';
  if (/^requested review from /i.test(body))
    return assigned ? 'assigned' : 'requested';
  if (/^reopened\b/i.test(body)) return 'reopened';
  if (/^marked this merge request as (?:\*\*)?ready\b/i.test(body))
    return 'ready';
  if (!fresh && /^added \d+ commits?\b/i.test(body)) return 'commits';
}

function requestState(mr: GitLabMergeRequestDC, lastNote = 0): RequestState {
  return {
    state: mr.state,
    sha: mr.sha ?? mr.diff_refs?.head_sha,
    draft: Boolean(mr.draft ?? mr.work_in_progress),
    reviewers: (mr.reviewers ?? []).map((user) => user.id),
    updated: mr.updated_at,
    count: mr.user_notes_count,
    lastNote,
  };
}

function transitions(
  mr: GitLabMergeRequestDC,
  previous: RequestSnapshot,
  next: RequestState,
  reviewer: number | undefined,
) {
  const before = previous.requests[mr.iid];
  const fresh = !before && createdSince(mr.created_at, previous, mr.iid);
  const found = new Set<MergeEvent>();
  if (fresh) found.add('opened');
  if (before?.state !== next.state) {
    if (next.state === 'opened' && before?.state === 'closed')
      found.add('reopened');
    if (
      (next.state === 'merged' || next.state === 'closed') &&
      (before ||
        fresh ||
        Date.parse(mr.merged_at || mr.closed_at || '') > previous.time)
    )
      found.add(next.state);
  }
  if (before?.draft && !next.draft) found.add('ready');
  if (before?.sha && next.sha && before.sha !== next.sha) found.add('commits');
  const assigned = next.reviewers.some(
    (id) =>
      (reviewer === undefined || id === reviewer) &&
      !before?.reviewers.includes(id),
  );
  if (assigned && (before || fresh)) found.add('assigned');
  return { before, fresh, assigned, found };
}

function* collectNotes(
  { projectId, events }: Subscription,
  previous: RequestSnapshot,
  iid: number,
  next: RequestState,
  update: ReturnType<typeof transitions>,
  user?: number,
): Read<void> {
  const { before, fresh, assigned, found } = update;
  if (before && before.updated === next.updated && before.count === next.count)
    return;
  const needNotes = events.some((event) =>
    [
      'requested',
      'approved',
      'unapproved',
      'changes',
      'comment',
      'reply',
    ].includes(event),
  );
  const unknown =
    !before &&
    !fresh &&
    events.some((event) =>
      ['assigned', 'reopened', 'ready', 'commits'].includes(event),
    );
  if (!needNotes && !unknown) return;

  const discussions = yield* notificationDiscussions(projectId, iid);
  const boundary = Math.max(
    previous.time,
    Date.parse(before?.updated ?? '') || 0,
  );
  for (const { notes } of discussions.items) {
    for (let i = 0; i < notes.length; i++) {
      const note = notes[i];
      next.lastNote = Math.max(next.lastNote, note.id);
      if (
        note.id <= (before?.lastNote ?? 0) ||
        !(Date.parse(note.created_at) > boundary)
      )
        continue;
      if (note.system) {
        const event = systemEvent(note, assigned, fresh);
        if (event) found.add(event);
      } else if (note.author?.id !== user && !readReviewedFiles(note.body)) {
        found.add(i === 0 ? 'comment' : 'reply');
      }
    }
  }
}

export function* readRequests(
  subscription: Subscription,
  previous: RequestSnapshot | undefined,
  changes: Change[],
): Read<RequestSnapshot> {
  const { projectId, scope, events } = subscription;
  const user =
    scope !== 'all' || events.includes('comment') || events.includes('reply')
      ? (previous?.user ?? (yield* notificationUser()))
      : undefined;
  const { items, time } = yield* notificationRequests(
    projectId,
    previous?.time,
    scope === 'mine',
  );
  const requests = { ...previous?.requests };
  let highest = previous?.highest ?? 0;

  for (const mr of items) {
    const { iid } = mr;
    if (!Number.isSafeInteger(iid) || iid <= 0)
      throw new Error('Invalid merge request');
    highest = Math.max(highest, iid);
    const next = requestState(mr, previous?.requests[iid]?.lastNote);
    requests[iid] = next;
    if (
      !previous ||
      (scope === 'mine' && mr.author?.id !== user) ||
      (scope === 'reviewer' && !next.reviewers.some((id) => id === user))
    )
      continue;

    const update = transitions(
      mr,
      previous,
      next,
      scope === 'reviewer' ? user : undefined,
    );
    yield* collectNotes(subscription, previous, iid, next, update, user);
    const selected = events.filter((event) => update.found.has(event));
    if (selected.length)
      changes.push({ iid, labels: selected, text: mr.title });
  }
  trimHistory(requests, (item) => item.state !== 'opened');
  return { time, highest, requests, user };
}
