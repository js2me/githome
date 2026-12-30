import { isDiscussionResolved } from '@/shared/lib/gitlab/discussions/diff-discussions';
import { gitlabPost } from '../../../client';
import type { GitLabIssue } from '../../issues/contracts';
import { issuesPath } from '../../issues/issues';
import { checkDiscussionIssue, issueFailure, readThread } from './access';
import {
  assertTarget,
  DiscussionIssueError,
  discussionLink,
  type IssueDiscussion,
  positive,
} from './target';

export interface DiscussionIssueFields {
  title: string;
  description: string;
  confidential: boolean;
}
export interface CreatedDiscussionIssue {
  iid: number;
  title: string;
  resolution: 'resolved' | 'open' | 'unknown';
}

export function validIssue(fields: DiscussionIssueFields) {
  return (
    !!fields.title.trim() &&
    fields.title.trim().length <= 255 &&
    fields.description.length <= 1_048_576
  );
}

export async function createDiscussionIssue(
  input: IssueDiscussion,
  fields: DiscussionIssueFields,
  signal: AbortSignal,
  isCurrent: () => boolean,
): Promise<CreatedDiscussionIssue> {
  const target = { ...input };
  assertTarget(target);
  const { connection, projectPath, projectId, iid, discussionId, rootId } =
    target;
  if (!validIssue(fields)) throw new DiscussionIssueError('invalid');
  const link = discussionLink(connection, projectPath, iid, rootId);
  // Supplying a description prevents GitLab from copying the comment body.
  const body = {
    title: fields.title.trim(),
    description: [fields.description.trim(), `[!${iid} · #${rootId}](${link})`]
      .filter(Boolean)
      .join('\n\n'),
    confidential: fields.confidential,
    merge_request_to_resolve_discussions_of: iid,
    discussion_to_resolve: discussionId,
  };
  if (body.description.length > 1_048_576)
    throw new DiscussionIssueError('invalid');
  await checkDiscussionIssue(target, signal);
  signal.throwIfAborted();
  if (!isCurrent()) throw new DiscussionIssueError('changed');
  let issue: GitLabIssue;
  try {
    issue = await gitlabPost<GitLabIssue>(
      connection,
      issuesPath(projectId),
      body,
      signal,
    );
    if (
      !issue ||
      issue.project_id !== projectId ||
      !positive(issue.iid) ||
      !positive(issue.id) ||
      typeof issue.title !== 'string'
    )
      throw new DiscussionIssueError('uncertain');
  } catch (error) {
    throw issueFailure(error, true);
  }
  // Creation can succeed after another actor resolved the thread, permissions
  // changed, or the discussion disappeared. Never submit again to verify it.
  let resolution: CreatedDiscussionIssue['resolution'] = 'unknown';
  try {
    const thread = await readThread(target, signal);
    if (thread.resolved !== false && isDiscussionResolved(thread))
      resolution = 'resolved';
    else if (
      thread.resolved !== true &&
      thread.notes.some((note) => note.resolvable && note.resolved === false)
    )
      resolution = 'open';
  } catch {
    // Preserve the known issue ID if the follow-up read failed.
  }
  return { iid: issue.iid, title: issue.title, resolution };
}
