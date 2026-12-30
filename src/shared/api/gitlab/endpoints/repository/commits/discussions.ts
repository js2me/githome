import type {
  CreateDiffCommentInput,
  ReviewDiscussion,
  ReviewNote,
} from '@/shared/api/forge/review-contracts';
import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';
import {
  fetchGitlabJson,
  GitLabApiError,
  gitlabDelete,
  gitlabPost,
  gitlabPut,
} from '../../../client';
import { commentPosition } from '../../merge-requests/discussions/position';
import type { CommitTarget } from './apply';

export type CommitDiscussionChange =
  | { kind: 'comment' | 'thread'; body: string }
  | { kind: 'inline'; input: CreateDiffCommentInput; parent: string }
  | { kind: 'reply'; discussion: ReviewDiscussion; body: string }
  | { kind: 'edit'; discussion: ReviewDiscussion; noteId: number; body: string }
  | { kind: 'delete'; discussion: ReviewDiscussion; noteId: number };

const validId = (value: number) => Number.isSafeInteger(value) && value > 0;

function commitPath({ projectId, sha }: CommitTarget) {
  if (!validId(projectId) || !isFullCommitSha(sha))
    throw new LocalizedError('commits.noteChanged');
  return `/projects/${projectId}/repository/commits/${sha}`;
}

export const discussionsPath = (target: CommitTarget) =>
  `${commitPath(target)}/discussions`;

function check(signal: AbortSignal) {
  signal.throwIfAborted();
  if (!isOnline()) throw new LocalizedError('connection.offline');
}

const validNote = (note: ReviewNote) =>
  note && validId(note.id) && typeof note.body === 'string';

const validDiscussion = (id: string) => !!id && /^[a-zA-Z0-9_-]+$/.test(id);

async function positionFor(change: CommitDiscussionChange, sha: string) {
  let position: Awaited<ReturnType<typeof commentPosition>> | undefined;
  if (change.kind === 'inline') {
    if (
      !isFullCommitSha(change.parent) ||
      sha === change.parent ||
      !change.input.oldPath ||
      !change.input.newPath
    )
      throw new LocalizedError('review.cannotPostACommentWithoutDiffRefs');
    position = await commentPosition(
      { base_sha: change.parent, start_sha: change.parent, head_sha: sha },
      change.input,
    );
  }
  return position;
}

function verifyDiscussion(
  result: ReviewDiscussion,
  position: Awaited<ReturnType<typeof positionFor>>,
) {
  const note = result?.notes?.[0];
  if (!validDiscussion(result?.id) || !validNote(note))
    throw new LocalizedError('commits.noteUncertain');
  if (
    position &&
    (note.position?.head_sha !== position.head_sha ||
      note.position.base_sha !== position.base_sha ||
      note.position.start_sha !== position.start_sha ||
      note.position.old_path !== position.old_path ||
      note.position.new_path !== position.new_path ||
      note.position.position_type !== position.position_type)
  )
    throw new LocalizedError('commits.noteUncertain');
}

async function checkNote(
  { connection }: CommitTarget,
  change: Extract<CommitDiscussionChange, { noteId: number }>,
  notes: string,
  signal: AbortSignal,
) {
  const { discussion } = change;
  const expected = discussion.notes.find(({ id }) => id === change.noteId);
  if (!expected || !validId(expected.id) || expected.system)
    throw new LocalizedError('commits.noteChanged');
  const url = `${notes}/${expected.id}`;
  const latest = await fetchGitlabJson<ReviewNote>(connection, url, {
    signal,
    cache: 'no-store',
  });
  if (
    latest?.id !== expected.id ||
    latest.body !== expected.body ||
    latest.updated_at !== expected.updated_at ||
    latest.author?.id !== expected.author?.id ||
    latest.system
  )
    throw new LocalizedError('commits.noteChanged');
  return { url, expected };
}

export async function writeCommitDiscussion(
  target: CommitTarget,
  change: CommitDiscussionChange,
  signal: AbortSignal,
): Promise<ReviewDiscussion | undefined> {
  check(signal);
  const { connection, sha } = target;
  const path = discussionsPath(target);
  const body =
    change.kind === 'inline'
      ? change.input.body
      : change.kind === 'delete'
        ? undefined
        : change.body;
  if (change.kind !== 'delete' && !body?.trim())
    throw new LocalizedError('review.enterAComment');

  // A successful POST without a usable response must not be replayed.
  let writing = false;
  try {
    if (change.kind === 'comment') {
      writing = true;
      const result = await gitlabPost<{ note: string }>(
        connection,
        `${commitPath(target)}/comments`,
        { note: body },
        signal,
      );
      if (typeof result?.note !== 'string')
        throw new LocalizedError('commits.noteUncertain');
      // GitLab's single-comment endpoint does not return a note ID.
      return;
    }
    if (change.kind === 'thread' || change.kind === 'inline') {
      const position = await positionFor(change, sha);
      check(signal);
      writing = true;
      const result = await gitlabPost<ReviewDiscussion>(
        connection,
        path,
        { body, position },
        signal,
      );
      verifyDiscussion(result, position);
      return result;
    }

    if (!('discussion' in change) || !validDiscussion(change.discussion.id))
      throw new LocalizedError('commits.noteChanged');
    const { discussion } = change;
    const notes = `${path}/${discussion.id}/notes`;
    if (change.kind === 'reply') {
      // Individual commit comments cannot be converted into threads in GitLab.
      if (
        discussion.individual_note ||
        !discussion.notes.length ||
        discussion.notes[0].system
      )
        throw new LocalizedError('commits.noteChanged');
      writing = true;
      const note = await gitlabPost<ReviewNote>(
        connection,
        notes,
        { body },
        signal,
      );
      if (!validNote(note) || discussion.notes.some(({ id }) => id === note.id))
        throw new LocalizedError('commits.noteUncertain');
      return { ...discussion, notes: [...discussion.notes, note] };
    }

    const { url, expected } = await checkNote(target, change, notes, signal);
    check(signal);
    writing = true;
    if (change.kind === 'delete') {
      await gitlabDelete(connection, url, signal);
      return {
        ...discussion,
        notes: discussion.notes.filter(({ id }) => id !== expected.id),
      };
    }
    const saved = await gitlabPut<ReviewNote>(
      connection,
      url,
      { body },
      signal,
    );
    if (!validNote(saved) || saved.id !== expected.id)
      throw new LocalizedError('commits.noteUncertain');
    return {
      ...discussion,
      notes: discussion.notes.map((note) =>
        note.id === saved.id ? saved : note,
      ),
    };
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof GitLabApiError && error.status === 403)
      throw new LocalizedError('commits.noteDenied');
    if (writing && (!(error instanceof GitLabApiError) || error.status >= 500))
      throw new LocalizedError('commits.noteUncertain');
    throw error;
  }
}
