import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import {
  buildGitlabPath,
  fetchGitlabJson,
  GitLabApiError,
  gitlabDelete,
  gitlabFetch,
  gitlabPost,
  gitlabPut,
} from '../../client';
import type { GitLabProjectLabelDC, GitLabUserDC } from '../../data-contracts';
import { fetchPaginatedItems } from '../../fetch-paginated-items';
import type {
  GitLabIssue,
  IssueFields,
  IssueFilters,
  IssueMilestone,
  IssueTarget,
  IssueTimeStats,
} from './contracts';

export const issuesPath = (projectId: number) =>
  `/projects/${projectId}/issues`;
export const issuePath = ({ projectId, issueIid }: IssueTarget) =>
  `${issuesPath(projectId)}/${issueIid}`;

export async function listIssues(
  connection: GitLabConnection,
  projectId: number,
  filters: IssueFilters,
  page: number,
  signal?: AbortSignal,
) {
  const perPage = 20;
  const response = await gitlabFetch(
    connection,
    buildGitlabPath(issuesPath(projectId), {
      ...filters,
      scope: 'all',
      page,
      per_page: perPage,
    }),
    signal,
  );
  const issues: GitLabIssue[] = await response.json();
  const next = response.headers.get('x-next-page');
  const link = response.headers.get('link');
  const totalPages = response.headers.get('x-total-pages');
  const hasNext =
    Boolean(next || link?.includes('rel="next"')) ||
    (totalPages
      ? page < Number(totalPages)
      : next === null && !link && issues.length === perPage);
  const total = response.headers.get('x-total');
  return { issues, hasNext, total: total == null ? undefined : Number(total) };
}

export const getIssue = (
  connection: GitLabConnection,
  target: IssueTarget,
  signal?: AbortSignal,
) => fetchGitlabJson<GitLabIssue>(connection, issuePath(target), { signal });

export const createIssue = (
  connection: GitLabConnection,
  projectId: number,
  fields: IssueFields & { title: string },
) => gitlabPost<GitLabIssue>(connection, issuesPath(projectId), fields);

export const updateIssue = (
  connection: GitLabConnection,
  target: IssueTarget,
  fields: IssueFields,
) => gitlabPut<GitLabIssue>(connection, issuePath(target), fields);

export const deleteIssue = (
  connection: GitLabConnection,
  target: IssueTarget,
) => gitlabDelete(connection, issuePath(target));

export const setIssueSubscription = (
  connection: GitLabConnection,
  target: IssueTarget,
  subscribed: boolean,
) =>
  gitlabPost<GitLabIssue>(
    connection,
    `${issuePath(target)}/${subscribed ? 'subscribe' : 'unsubscribe'}`,
    {},
  );

export async function addIssueTodo(
  connection: GitLabConnection,
  target: IssueTarget,
) {
  try {
    await gitlabFetch(connection, `${issuePath(target)}/todo`, undefined, {
      method: 'POST',
    });
  } catch (error) {
    if (!(error instanceof GitLabApiError) || error.status !== 304) throw error;
  }
}

export const updateIssueTime = (
  connection: GitLabConnection,
  target: IssueTarget,
  action:
    | 'time_estimate'
    | 'add_spent_time'
    | 'reset_time_estimate'
    | 'reset_spent_time',
  duration?: string,
) =>
  gitlabPost<IssueTimeStats>(connection, `${issuePath(target)}/${action}`, {
    duration,
  });

export const getIssueLabels = (
  connection: GitLabConnection,
  projectId: number,
  signal: AbortSignal,
) =>
  fetchPaginatedItems<GitLabProjectLabelDC>(
    connection,
    `/projects/${projectId}/labels`,
    { include_ancestor_groups: true },
    signal,
  );

export const getIssueAssignees = (
  connection: GitLabConnection,
  projectId: number,
  signal: AbortSignal,
) =>
  fetchPaginatedItems<GitLabUserDC>(
    connection,
    `/projects/${projectId}/members/all`,
    {},
    signal,
  );

export const getIssueMilestones = (
  connection: GitLabConnection,
  projectId: number,
  signal: AbortSignal,
) =>
  fetchPaginatedItems<IssueMilestone>(
    connection,
    `/projects/${projectId}/milestones`,
    { include_ancestors: true },
    signal,
  );

export const transferIssue = (
  connection: GitLabConnection,
  target: IssueTarget,
  action: 'move' | 'clone',
  toProject: number,
  withNotes: boolean,
) =>
  gitlabPost<GitLabIssue>(connection, `${issuePath(target)}/${action}`, {
    to_project_id: toProject,
    ...(action === 'clone' ? { with_notes: withNotes } : {}),
  });
