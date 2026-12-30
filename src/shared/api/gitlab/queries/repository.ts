import type {
  GitLabBranchDC,
  GitLabCommitDC,
  GitLabMergeRequestChangeDC,
} from '@/shared/api/gitlab/data-contracts';
import { fetchPaginatedItemsByKey } from '@/shared/api/gitlab/fetch-paginated-items';
import {
  defineGitlabApiQuery,
  defineGitlabQuery,
  defineInfiniteGitlabQuery,
} from '@/shared/api/gitlab/queries/core/define-query';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { gitlabFilesKey, gitlabRestResourceKey } from './core/keys';
import { refreshAfterWrite } from './core/refresh-after-write';
import { gitlabProjectKey } from './projects/cache';

export function refreshRepository(
  connection: GitLabConnection,
  projectId: number,
) {
  for (const resource of ['branches', 'commits', 'tree']) {
    refreshAfterWrite({
      queryKey: gitlabRestResourceKey(
        connection,
        `/projects/${projectId}/repository/${resource}`,
      ),
    });
  }
  refreshAfterWrite({
    queryKey: ['repository-files', ...gitlabFilesKey(connection, projectId)],
  });
}

type RefSearch = { projectId: number; search: string };

const branchesPath = (projectId: number) =>
  `/projects/${projectId}/repository/branches`;

export const createProjectBranchSuggestionsQuery = defineGitlabApiQuery<
  GitLabBranchDC[],
  RefSearch
>({
  queryKey: ({ connection, projectId, search }) => [
    ...gitlabRestResourceKey(connection, branchesPath(projectId)),
    'all',
    search,
  ],
  queryFn: ({ connection, projectId, search, signal }) =>
    fetchPaginatedItemsByKey(
      (branch: GitLabBranchDC) => branch.name,
      connection,
      branchesPath(projectId),
      search ? { search } : {},
      signal,
    ),
});

export const createProjectTagSuggestionsQuery = defineGitlabQuery<
  { name: string }[],
  RefSearch
>(({ projectId, search }) => ({
  path: `/projects/${projectId}/repository/tags`,
  query: { search: search || undefined, per_page: 10 },
}));

export const createCommitDiffQuery = defineInfiniteGitlabQuery<
  GitLabMergeRequestChangeDC,
  { projectId: number; commitId: string }
>(({ projectId, commitId }) => ({
  path: `/projects/${projectId}/repository/commits/${commitId}/diff`,
  query: { per_page: 100 },
}));

export const createCommitQuery = defineGitlabQuery<
  GitLabCommitDC | null,
  { projectId: number; sha: string }
>(({ projectId, sha }) => ({
  path: `/projects/${projectId}/repository/commits/${encodeURIComponent(sha)}`,
  notFoundAsNull: true,
}));

export function refreshInitialRepository(
  connection: GitLabConnection,
  projectId: number,
) {
  refreshRepository(connection, projectId);
  refreshAfterWrite({ queryKey: gitlabProjectKey(connection, projectId) });
}
