import type { GitLabMergeRequestDC, GitLabNoteDC } from '@/shared/api/gitlab/data-contracts';
import {
  createdSince, notificationDiscussions, notificationRequests, notificationUser, type Read,
} from '@/shared/api/gitlab/endpoints/notifications/read';
import { readReviewedFiles } from '@/shared/lib/reviewed-files/note';
import type { MergeEvent, Subscription } from '../subscription';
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

export interface RequestSnapshot {
  user?: number;
  time: number;
  highest: number;
  requests: Record<number, RequestState>;
}

function reviewerChange(note: GitLabNoteDC, assigned: boolean): MergeEvent | undefined {
  const body = note.body.trim();
  if (/^approved this merge request/i.test(body)) return 'approved';
  if (/^unapproved this merge request/i.test(body)) return 'unapproved';
  if (/^requested changes\b/i.test(body)) return 'changes';
  if (/^(?:re-)?requested (?:a new )?review from /i.test(body))
    return assigned ? 'assigned' : 'requested';
}

function requestState(mr: GitLabMergeRequestDC, lastNote = 0): RequestState {
  return {
    state: mr.state, sha: mr.sha ?? mr.diff_refs?.head_sha,
    draft: Boolean(mr.draft ?? mr.work_in_progress),
    reviewers: (mr.reviewers ?? []).map(user => user.id),
    updated: mr.updated_at, count: mr.user_notes_count, lastNote,
  };
}

export function* readRequests(
  subscription: Subscription, previous: RequestSnapshot | undefined, changes: Change[],
): Read<RequestSnapshot> {
  const {projectId, scope, events} = subscription;
  const wants = (event: MergeEvent) => events.includes(event);
  const user = scope !== 'all' || wants('comment') || wants('reply')
    ? previous?.user ?? (yield* notificationUser()) : undefined;
  const {items, time} = yield* notificationRequests(projectId, previous?.time);
  const requests = {...previous?.requests};
  let highest = previous?.highest ?? 0;

  for (const mr of items) {
    const {iid} = mr;
    highest = Math.max(highest, iid);
    const before = previous?.requests[iid];
    const next = requestState(mr, before?.lastNote);
    requests[iid] = next;
    if (!previous || (scope === 'mine' && mr.author?.id !== user) ||
        (scope === 'reviewer' && !next.reviewers.includes(user!))) continue;

    const found = new Set<MergeEvent>();
    const fresh = !before && createdSince(mr.created_at, previous, iid);
    if (fresh) found.add('opened');
    if (before?.state !== next.state) {
      if (next.state === 'opened' && (before?.state === 'closed' ||
          (!before && !fresh && mr.closed_at))) found.add('reopened');
      if ((next.state === 'merged' || next.state === 'closed') &&
          (before || fresh || Date.parse(mr.merged_at || mr.closed_at || '') > previous.time))
        found.add(next.state);
    }
    if (before?.draft && !next.draft) found.add('ready');
    if (before?.sha && next.sha && before.sha !== next.sha) found.add('commits');
    const assigned = next.reviewers.some(id =>
      (scope !== 'reviewer' || id === user) && !before?.reviewers.includes(id));
    if (assigned && (before || fresh)) found.add('assigned');

    const changed = !before || before.updated !== next.updated || before.count !== next.count;
    const readReview = wants('requested') || wants('approved') || wants('unapproved') ||
      wants('changes') || wants('comment') || wants('reply');
    if (changed && (readReview || (!before && !fresh &&
        (wants('assigned') || wants('reopened') || wants('ready') || wants('commits'))))) {
      const discussions = yield* notificationDiscussions(projectId, iid);
      const boundary = Math.max(previous.time, Date.parse(before?.updated ?? '') || 0);
      for (const {notes} of discussions.items) {
        for (let i=0; i<notes.length; i++) {
          const note = notes[i];
          next.lastNote = Math.max(next.lastNote, note.id);
          if (note.id <= (before?.lastNote ?? 0) ||
              !(Date.parse(note.created_at) > boundary)) continue;
          if (note.system) {
            const event = reviewerChange(note, assigned);
            if (event) found.add(event);
            if (/removed approval/i.test(note.body)) found.add('unapproved');
            if (/^reopened\b/i.test(note.body)) found.add('reopened');
            if (/^marked this merge request as \*\*ready\*\*/i.test(note.body)) found.add('ready');
            if (!fresh && /^added \d+ commits?\b/i.test(note.body)) found.add('commits');
          } else if (note.author?.id !== user && !readReviewedFiles(note.body)) {
            found.add(i === 0 ? 'comment' : 'reply');
          }
        }
      }
    }
    const selected = events.filter(event => found.has(event));
    if (selected.length) changes.push({iid, labels: selected, text: mr.title});
  }
  const closed = Object.keys(requests).map(Number).filter(iid => requests[iid].state !== 'opened');
  if (closed.length > 200) {
    closed.sort((a,b) => requests[b].updated.localeCompare(requests[a].updated));
    for (const iid of closed.slice(200)) delete requests[iid];
  }
  return {time, highest, requests, user};
}
