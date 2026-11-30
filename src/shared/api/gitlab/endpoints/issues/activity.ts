import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import {
  fetchGitlabJson,
  gitlabDelete,
  gitlabPost,
  gitlabPut,
} from '../../client';
import type {
  GitLabDiscussionDC,
  GitLabNoteDC,
  GitLabUserDC,
} from '../../data-contracts';
import { fetchPaginatedItems } from '../../fetch-paginated-items';
import type {
  IssueAward,
  IssueLinkType,
  IssueTarget,
  LinkedIssue,
} from './contracts';
import { issuePath } from './issues';

const discussionsPath = (target: IssueTarget) =>
  `${issuePath(target)}/discussions`;
const threadPath = (target: IssueTarget, thread: string) =>
  `${discussionsPath(target)}/${encodeURIComponent(thread)}`;

export const getIssueDiscussions = (
  connection: GitLabConnection,
  target: IssueTarget,
  signal: AbortSignal,
) =>
  fetchPaginatedItems<GitLabDiscussionDC>(
    connection,
    discussionsPath(target),
    {},
    signal,
  );

export const getIssueViewer = (
  connection: GitLabConnection,
  signal: AbortSignal,
) => fetchGitlabJson<GitLabUserDC>(connection, '/user', { signal });

export const addIssueComment = (
  connection: GitLabConnection,
  target: IssueTarget,
  body: string,
  thread?: string,
  startThread = false,
) =>
  thread
    ? gitlabPost<GitLabNoteDC>(
        connection,
        `${threadPath(target, thread)}/notes`,
        { body },
      )
    : startThread
      ? gitlabPost<GitLabDiscussionDC>(connection, discussionsPath(target), {
          body,
        })
      : gitlabPost<GitLabNoteDC>(connection, `${issuePath(target)}/notes`, {
          body,
        });

const notePath = (target: IssueTarget, id: number, thread?: string) =>
  `${thread ? threadPath(target, thread) : issuePath(target)}/notes/${id}`;

export const editIssueComment = (
  connection: GitLabConnection,
  target: IssueTarget,
  id: number,
  body: string,
  thread?: string,
) =>
  gitlabPut<GitLabNoteDC>(connection, notePath(target, id, thread), { body });

export const deleteIssueComment = (
  connection: GitLabConnection,
  target: IssueTarget,
  id: number,
  thread?: string,
) => gitlabDelete(connection, notePath(target, id, thread));

export const getIssueLinks = (
  connection: GitLabConnection,
  target: IssueTarget,
  signal: AbortSignal,
) =>
  fetchPaginatedItems<LinkedIssue>(
    connection,
    `${issuePath(target)}/links`,
    {},
    signal,
  );

export const addIssueLink = (
  connection: GitLabConnection,
  target: IssueTarget,
  project: string,
  iid: number,
  linkType: IssueLinkType,
) =>
  gitlabPost(connection, `${issuePath(target)}/links`, {
    target_project_id: project,
    target_issue_iid: iid,
    link_type: linkType,
  });

export const removeIssueLink = (
  connection: GitLabConnection,
  target: IssueTarget,
  linkId: number,
) => gitlabDelete(connection, `${issuePath(target)}/links/${linkId}`);

const awardsPath = (target: IssueTarget) => `${issuePath(target)}/award_emoji`;
export const getIssueAwards = (
  connection: GitLabConnection,
  target: IssueTarget,
  signal: AbortSignal,
) =>
  fetchPaginatedItems<IssueAward>(connection, awardsPath(target), {}, signal);
export const toggleIssueAward = (
  connection: GitLabConnection,
  target: IssueTarget,
  name: string,
  awardId?: number,
) =>
  awardId
    ? gitlabDelete(connection, `${awardsPath(target)}/${awardId}`)
    : gitlabPost<IssueAward>(connection, awardsPath(target), { name });

export const getIssueRelatedMergeRequests = (
  connection: GitLabConnection,
  target: IssueTarget,
  kind: 'related_merge_requests' | 'closed_by',
  signal: AbortSignal,
) =>
  fetchPaginatedItems<{
    id: number;
    iid: number;
    project_id: number;
    title: string;
    web_url: string;
  }>(connection, `${issuePath(target)}/${kind}`, {}, signal);
