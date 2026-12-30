import type {
  GitLabMergeRequestDC,
  GitLabUserDC,
} from '@/shared/api/gitlab/data-contracts';
import {
  defineGitlabQuery,
  defineInfiniteGitlabQuery,
} from '@/shared/api/gitlab/queries/core/define-query';
import { type RequestListParams, requestListQuery } from './list-query/params';

type SearchRequest = GitLabMergeRequestDC & { references?: { full?: string } };

export const createMergeRequestPaletteQuery = defineGitlabQuery<
  SearchRequest[],
  { term: string; iid?: string }
>(({ term, iid }) => ({
  path: '/merge_requests',
  query: {
    scope: 'all',
    state: 'all',
    per_page: 8,
    order_by: 'updated_at',
    ...(iid ? { 'iids[]': iid } : { search: term, in: 'title' }),
  },
}));

export const createProjectOpenMergeRequestsPreviewQuery = defineGitlabQuery<
  GitLabMergeRequestDC[],
  { projectId: number }
>(({ projectId }) => ({
  path: `/projects/${projectId}/merge_requests`,
  query: {
    scope: 'all',
    state: 'opened',
    order_by: 'updated_at',
    sort: 'desc',
    // Ten results are enough to distinguish 9 from 9+ in the sidebar.
    per_page: 10,
  },
}));

export const createProjectMergeRequestListQuery = defineInfiniteGitlabQuery<
  GitLabMergeRequestDC,
  RequestListParams & { projectId: number }
>((params) => ({
  path: `/projects/${params.projectId}/merge_requests`,
  query: requestListQuery(params),
}));

export const createGroupMergeRequestListQuery = defineInfiniteGitlabQuery<
  GitLabMergeRequestDC,
  RequestListParams & { groupId: number }
>((params) => ({
  path: `/groups/${params.groupId}/merge_requests`,
  query: requestListQuery(params, true),
}));

export const createMergeRequestAuthorSearchQuery = defineGitlabQuery<
  GitLabUserDC[],
  { search: string }
>(({ search }) => ({
  path: '/users',
  query: { search, per_page: 20 },
}));
