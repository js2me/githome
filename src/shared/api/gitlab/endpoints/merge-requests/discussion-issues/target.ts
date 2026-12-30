import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import {
  canToggleDiscussionResolution,
  isDiscussionResolved,
} from '@/shared/lib/gitlab/discussions/diff-discussions';
import { internalNote } from '@/shared/lib/gitlab/discussions/internal';
import {
  normalizeGitlabBaseUrl,
  parseWebUrl,
} from '@/shared/lib/gitlab/links/gitlab-url';
import type { GitLabDiscussionDC, GitLabNoteDC } from '../../../data-contracts';

export interface IssueDiscussion {
  connection: GitLabConnection;
  projectId: number;
  projectPath: string;
  mrId: number;
  iid: number;
  discussionId: string;
  rootId: number;
  revision: string;
}

export interface DiscussionDetails extends GitLabDiscussionDC {
  resolved?: boolean;
  resolvable?: boolean;
  internal?: boolean;
  confidential?: boolean;
  notes: (GitLabNoteDC & {
    noteable_id?: number;
    noteable_type?: string;
    noteable_iid?: number;
    project_id?: number;
  })[];
}

export type IssueProblem =
  | 'changed'
  | 'denied'
  | 'failed'
  | 'private'
  | 'invalid'
  | 'uncertain'
  | 'limited';
export class DiscussionIssueError extends Error {
  constructor(readonly reason: IssueProblem) {
    super(reason);
    this.name = 'DiscussionIssueError';
  }
}
export const positive = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

// Omitting discussion_to_resolve on GitLab resolves EVERY open thread in this MR.
export const validDiscussionId = (id: unknown): id is string =>
  typeof id === 'string' &&
  /^[\w-]{1,128}$/.test(id) &&
  !['null', 'undefined', '0', '-'].includes(id);

export function discussionLink(
  connection: GitLabConnection,
  projectPath: string,
  iid: number,
  rootId: number,
) {
  const url = parseWebUrl(normalizeGitlabBaseUrl(connection.gitlabUrl));
  if (
    !url ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !positive(iid) ||
    !positive(rootId) ||
    !/^[\w.-]+(?:\/[\w.-]+)+$/.test(projectPath) ||
    projectPath
      .split('/')
      .some((part) => part === '.' || part === '..' || part === '-')
  )
    return;
  url.pathname = `${url.pathname.replace(/\/$/, '')}/${projectPath}/-/merge_requests/${iid}`;
  url.hash = `note_${rootId}`;
  return url.href;
}

export function publicThread(thread: DiscussionDetails) {
  return !internalNote(thread) && !thread.notes.some(internalNote);
}

export function unresolvedThread(thread: DiscussionDetails) {
  const root = thread.notes[0];
  return (
    validDiscussionId(thread.id) &&
    thread.individual_note === false &&
    !!root &&
    !root.system &&
    positive(root.id) &&
    publicThread(thread) &&
    thread.resolvable !== false &&
    thread.resolved !== true &&
    canToggleDiscussionResolution(thread) &&
    !isDiscussionResolved(thread)
  );
}

// Never persist this comparison or put note bodies into a query key.
export function discussionRevision(thread: DiscussionDetails) {
  return JSON.stringify(
    thread.notes.map((note) => [
      note.id,
      note.author?.id,
      note.body,
      note.created_at,
      note.updated_at,
      note.system === true,
      note.resolvable === true,
      note.resolved === true,
      note.position?.old_path,
      note.position?.new_path,
      note.position?.old_line,
      note.position?.new_line,
    ]),
  );
}

export function assertTarget(target: IssueDiscussion) {
  const {
    connection,
    projectPath,
    projectId,
    mrId,
    iid,
    discussionId,
    rootId,
    revision,
  } = target;
  if (
    !validDiscussionId(discussionId) ||
    !positive(projectId) ||
    !positive(mrId) ||
    !revision ||
    !discussionLink(connection, projectPath, iid, rootId) ||
    (connection.provider && connection.provider !== 'gitlab')
  )
    throw new DiscussionIssueError('changed');
}

export function checkIdentity(
  target: IssueDiscussion,
  thread: DiscussionDetails,
) {
  if (
    !thread ||
    thread.id !== target.discussionId ||
    thread.individual_note !== false ||
    !Array.isArray(thread.notes) ||
    thread.notes[0]?.id !== target.rootId
  )
    throw new DiscussionIssueError('changed');
  if (!publicThread(thread)) throw new DiscussionIssueError('private');
  for (const note of thread.notes) {
    if (
      !positive(note.id) ||
      note.noteable_type !== 'MergeRequest' ||
      note.project_id !== target.projectId ||
      note.noteable_id !== target.mrId ||
      note.noteable_iid !== target.iid
    )
      throw new DiscussionIssueError('changed');
    if (note.internal !== false && note.confidential !== false)
      throw new DiscussionIssueError('private');
  }
}
