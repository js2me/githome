import type {
  GitLabMergeRequestDC,
  GitLabUserDC,
} from '@/shared/api/gitlab/data-contracts';
import {
  defineGitlabQuery,
  defineInfiniteGitlabQuery,
} from '@/shared/api/gitlab/queries/core/define-query';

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
  {
    projectId: number;
    search: string;
    filter: 'opened' | 'mine' | 'closed' | 'merged' | 'all';
    authorUsername?: string;
    assigneeUsername?: string;
  }
>(({ projectId, search, filter, authorUsername, assigneeUsername }) => {
  const iid = search.match(/^!?(\d+)$/)?.[1];
  const title = iid ? undefined : search || undefined;

  return {
    path: `/projects/${projectId}/merge_requests`,
    query: {
      ...(filter === 'mine'
        ? { scope: 'created_by_me' }
        : {
            state: filter,
            author_username: authorUsername,
            assignee_username: assigneeUsername,
          }),
      'iids[]': iid,
      search: title,
      in: title ? 'title' : undefined,
      order_by: 'updated_at',
      sort: 'desc',
      per_page: 20,
    },
  };
});

export const createMergeRequestAuthorSearchQuery = defineGitlabQuery<
  GitLabUserDC[],
  { search: string }
>(({ search }) => ({
  path: '/users',
  query: { search, per_page: 20 },
}));
