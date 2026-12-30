import { fetchGitlabJson, gitlabGraphql } from '../../../client';
import {
  assertTarget,
  checkIdentity,
  type DiscussionDetails,
  DiscussionIssueError,
  discussionRevision,
  type IssueDiscussion,
  unresolvedThread,
} from './target';

interface Grant {
  project?: { id: string; userPermissions?: { createIssue?: boolean } };
  note?: {
    id: string;
    internal?: boolean;
    noteableType?: string;
    project?: { id: string };
    userPermissions?: { resolveNote?: boolean };
  };
}

const accessQuery = `query DiscussionIssueAccess($path: ID!, $note: NoteID!) {
  project(fullPath: $path) { id userPermissions { createIssue } }
  note(id: $note) { id internal noteableType project { id } userPermissions { resolveNote } }
}`;

export function issueFailure(error: unknown, sent = false) {
  if (error instanceof DiscussionIssueError) return error;
  const status =
    error && typeof error === 'object' && 'status' in error
      ? Number(error.status)
      : 0;
  if (status === 429) return new DiscussionIssueError('limited');
  if (status === 401 || status === 403)
    return new DiscussionIssueError('denied');
  if (status === 404 || status === 409)
    return new DiscussionIssueError('changed');
  if (sent && (status === 400 || status === 422))
    return new DiscussionIssueError('invalid');
  return new DiscussionIssueError(sent ? 'uncertain' : 'failed');
}

async function checkPermissions(target: IssueDiscussion, signal: AbortSignal) {
  const { connection, rootId, projectId, projectPath } = target;
  const expectedProject = `gid://gitlab/Project/${projectId}`;
  // GitLab checks :resolve_note on the first note of a discussion.
  const { project, note } = await gitlabGraphql<Grant>(
    connection,
    accessQuery,
    {
      path: projectPath,
      note: `gid://gitlab/Note/${rootId}`,
    },
    signal,
  );
  if (
    !project?.userPermissions?.createIssue ||
    !note?.userPermissions?.resolveNote
  )
    throw new DiscussionIssueError('denied');
  if (note.internal !== false) throw new DiscussionIssueError('private');
  if (
    project.id !== expectedProject ||
    note.project?.id !== expectedProject ||
    note.noteableType !== 'MergeRequest' ||
    !['Note', 'DiffNote', 'DiscussionNote'].some(
      (kind) => note.id === `gid://gitlab/${kind}/${rootId}`,
    )
  )
    throw new DiscussionIssueError('changed');
}

export async function readThread(target: IssueDiscussion, signal: AbortSignal) {
  assertTarget(target);
  signal.throwIfAborted();
  const thread = await fetchGitlabJson<DiscussionDetails>(
    target.connection,
    `/projects/${target.projectId}/merge_requests/${target.iid}/discussions/${encodeURIComponent(target.discussionId)}`,
    { signal, cache: 'no-store' },
  );
  checkIdentity(target, thread);
  return thread;
}

export async function checkDiscussionIssue(
  target: IssueDiscussion,
  signal: AbortSignal,
) {
  assertTarget(target);
  signal.throwIfAborted();
  try {
    const [thread] = await Promise.all([
      readThread(target, signal),
      checkPermissions(target, signal),
    ]);
    if (
      !unresolvedThread(thread) ||
      discussionRevision(thread) !== target.revision
    )
      throw new DiscussionIssueError('changed');
  } catch (error) {
    signal.throwIfAborted();
    throw issueFailure(error);
  }
}
