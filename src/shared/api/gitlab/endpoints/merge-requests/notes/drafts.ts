import { hashKey } from '@tanstack/query-core';
import type { CreateDiffCommentInput } from '@/shared/api/forge/review-contracts';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  fetchGitlabJson,
  gitlabFetch,
  gitlabPost,
  gitlabPut,
} from '../../../client';
import type { GitLabNotePositionDC } from '../../../data-contracts';
import { getCurrentUserId } from '../../get-current-user';
import { commentPosition, type DiffRefs } from '../discussions/position';
import { getMergeRequestDetail } from '../get-merge-request-detail';
import { reviewSupport } from '../versions/review-support';
import { publishReview } from './review-publication';

export interface DraftTarget {
  connection: GitLabConnection;
  projectId: number;
  iid: number;
  mergeRequestId: number;
  authorId: number;
}

export interface DraftNote {
  id: number;
  author_id: number;
  merge_request_id: number;
  note: string;
  position?: GitLabNotePositionDC | null;
  commit_id?: string | null;
  discussion_id?: string | null;
  line_code?: string | null;
  resolve_discussion?: boolean;
}

export type NewDraft =
  | { body: string; replyTo?: string; resolve?: boolean }
  | { refs: DiffRefs; input: CreateDiffCommentInput };

export type DraftChange =
  | { type: 'edit'; original: DraftNote; body: string }
  | { type: 'publish' | 'delete'; original: DraftNote }
  | {
      type: 'publishAll';
      originals: readonly DraftNote[];
      retained?: readonly DraftNote[];
      summary: string;
    };

const changed = () => new LocalizedError('draftReview.changed');
const validId = (value: number) => Number.isSafeInteger(value) && value > 0;

function draftsPath(target: DraftTarget) {
  const { projectId, iid, mergeRequestId, authorId } = target;
  if (![projectId, iid, mergeRequestId, authorId].every(validId))
    throw changed();
  return `/projects/${projectId}/merge_requests/${iid}/draft_notes`;
}

function checked(target: DraftTarget, note: DraftNote) {
  if (
    !note ||
    !validId(note.id) ||
    note.author_id !== target.authorId ||
    note.merge_request_id !== target.mergeRequestId ||
    typeof note.note !== 'string' ||
    (note.discussion_id != null && typeof note.discussion_id !== 'string') ||
    (note.commit_id != null && typeof note.commit_id !== 'string') ||
    (note.line_code != null && typeof note.line_code !== 'string') ||
    (note.resolve_discussion != null &&
      typeof note.resolve_discussion !== 'boolean') ||
    (note.position != null &&
      (typeof note.position !== 'object' || Array.isArray(note.position)))
  )
    throw changed();
  return note;
}

// GitLab returns this collection unpaginated. Do not persist private drafts in
// the offline query cache or fall back to a previous account's response.
export async function readDrafts(target: DraftTarget, signal: AbortSignal) {
  const rows = await fetchGitlabJson<DraftNote[]>(
    target.connection,
    draftsPath(target),
    {
      cache: 'no-store',
      signal,
    },
  );
  if (!Array.isArray(rows)) throw changed();
  const notes = rows.map((item) => checked(target, item));
  if (new Set(notes.map((item) => item.id)).size !== notes.length)
    throw changed();
  return notes.sort((a, b) => a.id - b.id);
}

export async function createDraft(
  target: DraftTarget,
  draft: NewDraft,
  signal: AbortSignal,
) {
  const note = 'input' in draft ? draft.input.body : draft.body;
  if (!note.trim()) throw new LocalizedError('review.enterAComment');
  const resolve = 'body' in draft && draft.resolve === true;
  if (resolve && !draft.replyTo?.trim()) throw changed();
  const body =
    'input' in draft
      ? { note, position: await commentPosition(draft.refs, draft.input) }
      : {
          note,
          in_reply_to_discussion_id: draft.replyTo,
          resolve_discussion: resolve || undefined,
        };
  signal.throwIfAborted();
  const saved = checked(
    target,
    await gitlabPost<DraftNote>(
      target.connection,
      draftsPath(target),
      body,
      signal,
    ),
  );
  // Keep the editor open if the server detached the draft, moved it to
  // another thread, or rewrote the author's Markdown before publication.
  if (saved.note.replaceAll('\r\n', '\n') !== note.replaceAll('\r\n', '\n'))
    throw changed();
  if (
    (body.in_reply_to_discussion_id &&
      saved.discussion_id !== body.in_reply_to_discussion_id) ||
    !!saved.resolve_discussion !== resolve
  )
    throw changed();
  if (
    body.position &&
    hashKey([positionOf(body.position)]) !==
      hashKey([positionOf(saved.position)])
  )
    throw changed();
  return saved;
}

// REST responses may reorder keys, omit nulls or return an all-null text
// position for a regular comment. Retain coordinates and full line ranges.
function withoutNulls(value: object): Record<string, unknown> {
  const result = Object.entries(value)
    .filter(([, item]) => item != null)
    .map(([key, item]) => [
      key,
      typeof item === 'object' ? withoutNulls(item) : item,
    ]);
  return Object.fromEntries(result);
}

function positionOf(position: DraftNote['position']) {
  if (!position) return;
  const fields = withoutNulls(position);
  const keys = Object.keys(fields);
  if (!keys.length || (keys.length === 1 && fields.position_type === 'text'))
    return;
  return fields;
}

export function sameNote(left: DraftNote, right: DraftNote) {
  return (
    left.id === right.id &&
    left.author_id === right.author_id &&
    left.merge_request_id === right.merge_request_id &&
    left.note === right.note &&
    (left.discussion_id ?? null) === (right.discussion_id ?? null) &&
    (left.commit_id ?? null) === (right.commit_id ?? null) &&
    (left.line_code ?? null) === (right.line_code ?? null) &&
    !!left.resolve_discussion === !!right.resolve_discussion &&
    hashKey([positionOf(left.position)]) ===
      hashKey([positionOf(right.position)])
  );
}

// Before GitLab 19.5, omitting position on update detached a draft from
// the diff. Regular notes can contain an empty position with all-null keys.
function editPosition(position: DraftNote['position']) {
  const fields = positionOf(position);
  if (!fields) return;
  if (
    !fields.head_sha ||
    !fields.base_sha ||
    !fields.start_sha ||
    !fields.position_type ||
    !(fields.new_path || fields.old_path)
  )
    throw changed();
  return fields;
}

async function updateDraft(
  target: DraftTarget,
  path: string,
  original: DraftNote,
  note: string,
  signal: AbortSignal,
) {
  if (!note.trim()) throw new LocalizedError('review.enterAComment');
  const position = editPosition(original.position);
  const edited = checked(
    target,
    await gitlabPut<DraftNote>(
      target.connection,
      path,
      { note, position },
      signal,
    ),
  );
  if (!sameNote({ ...original, note }, edited)) throw changed();
  return edited;
}

async function afterPublication(target: DraftTarget, signal: AbortSignal) {
  // A 204 can still leave some comments unpublished. Distinguish a failed
  // refresh from a failed submission to avoid posting a summary twice.
  try {
    return await readDrafts(target, signal);
  } catch {
    signal.throwIfAborted();
    throw new LocalizedError('draftReview.readAfterPublishFailed');
  }
}

export async function changeDrafts(
  target: DraftTarget,
  change: DraftChange,
  signal: AbortSignal,
) {
  const { connection } = target;
  const root = draftsPath(target);
  const originals =
    change.type === 'publishAll' ? change.originals : [change.original];
  const snapshot =
    change.type === 'publishAll' && change.retained
      ? [...originals, ...change.retained]
      : originals;
  if (
    (!originals.length &&
      (change.type !== 'publishAll' || !change.summary.trim())) ||
    new Set(snapshot.map((note) => checked(target, note).id)).size !==
      snapshot.length
  )
    throw changed();
  const byIds =
    change.type === 'publishAll' &&
    (originals.length > 1 || !!change.summary.trim()) &&
    (await reviewSupport(connection, signal)) === 'modern';
  signal.throwIfAborted();
  // An empty draft list cannot establish who is posting or which MR is
  // being reviewed. Re-read both identities before a summary-only review.
  if (!snapshot.length) {
    const [author, mr] = await Promise.all([
      getCurrentUserId(connection, signal),
      getMergeRequestDetail(connection, target.projectId, target.iid, signal),
    ]);
    if (
      author !== target.authorId ||
      mr.id !== target.mergeRequestId ||
      mr.project_id !== target.projectId ||
      mr.iid !== target.iid
    )
      throw changed();
    signal.throwIfAborted();
  }
  // Other GitLab clients can edit, move, publish or delete drafts while the
  // dialog is open. In older releases bulk_publish always sends every draft.
  const fresh = await readDrafts(target, signal);
  const byId = new Map(fresh.map((item) => [item.id, item]));
  if (
    (change.type === 'publishAll' && fresh.length !== snapshot.length) ||
    snapshot.some((item) => {
      const other = byId.get(item.id);
      return !other || !sameNote(item, other);
    })
  )
    throw changed();
  signal.throwIfAborted();
  if (change.type === 'publishAll') {
    await publishReview({
      connection,
      root,
      projectId: target.projectId,
      iid: target.iid,
      ids: originals.map((note) => note.id),
      summary: change.summary,
      byIds,
      signal,
      recheck: async (id) => {
        const current = await fetchGitlabJson<DraftNote>(
          connection,
          `${root}/${id}`,
          { signal, cache: 'no-store' },
        );
        if (!sameNote(byId.get(id)!, checked(target, current))) throw changed();
      },
    });
    return afterPublication(target, signal);
  }
  const path = `${root}/${change.original.id}`;
  if (change.type === 'edit') {
    const edited = await updateDraft(
      target,
      path,
      change.original,
      change.body,
      signal,
    );
    return fresh.map((item) => (item.id === edited.id ? edited : item));
  }
  if (change.type === 'delete') {
    await gitlabFetch(connection, path, signal, { method: 'DELETE' });
    return fresh.filter((item) => item.id !== change.original.id);
  }
  await gitlabFetch(connection, `${path}/publish`, signal, { method: 'PUT' });
  return afterPublication(target, signal);
}
