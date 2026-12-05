import type {
  GitLabCommitDC,
  GitLabMergeRequestChangeDC,
} from '@/shared/api/gitlab/data-contracts';
import {
  defineGitlabQuery,
  defineInfiniteGitlabQuery,
} from '@/shared/api/gitlab/queries/core/define-query';

export const createProjectRefSuggestionsQuery = defineGitlabQuery<
  { name: string }[],
  { projectId: number; kind: 'branches' | 'tags'; search: string }
>(({ projectId, kind, search }) => ({
  path: `/projects/${projectId}/repository/${kind}`,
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
