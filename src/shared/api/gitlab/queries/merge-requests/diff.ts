import { queryClient } from 'mobx-tanstack-query/preset';
import type {
  GitLabCommitDC,
  GitLabMergeRequestChangeDC,
  GitLabMergeRequestDC,
  GitLabMergeRequestVersionDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab/data-contracts';
import { getMergeRequestDiffStats } from '@/shared/api/gitlab/endpoints/merge-requests/get-merge-request-diff-stats';
import { gitlabApi } from '@/shared/api/gitlab/index';
import {
  defineGitlabApiQuery,
  defineInfiniteGitlabQuery,
} from '@/shared/api/gitlab/queries/core/define-query';

export const createMergeRequestVersionsQuery = defineGitlabApiQuery<
  GitLabMergeRequestVersionDC[],
  { project: GitLabProjectDC; mergeRequestIid: number } & {
    revision: string;
    scope: string;
  }
>({
  queryKey: ({ scope, revision }) => [
    'merge-request-versions',
    scope,
    revision,
  ],
  queryFn: ({ connection, project, mergeRequestIid, signal }) =>
    gitlabApi.getMergeRequestVersions(
      connection,
      project,
      mergeRequestIid,
      signal,
    ),
});

export const createMergeRequestDiffStatsQuery = defineGitlabApiQuery<
  Awaited<ReturnType<typeof getMergeRequestDiffStats>>,
  {
    project: GitLabProjectDC;
    mergeRequestIid: number;
    revision: string;
    version: GitLabMergeRequestVersionDC | null;
  }
>({
  queryKey: ({ revision }) => ['merge-request-diff-stats', revision],
  queryFn: ({ connection, project, mergeRequestIid, version, signal }) =>
    getMergeRequestDiffStats(
      connection,
      project,
      mergeRequestIid,
      version?.id ?? null,
      signal,
    ),
});

interface MergeRequestChangeSnapshot {
  changes: GitLabMergeRequestChangeDC[];
  complete: boolean;
}

const mergeRequestChangesKey = (revision: string) =>
  ['merge-request-changes', revision] as const;

export const createMergeRequestChangesQuery = defineGitlabApiQuery<
  MergeRequestChangeSnapshot,
  { project: GitLabProjectDC; mergeRequestIid: number } & {
    revision: string;
    version: GitLabMergeRequestVersionDC | null;
    detail: GitLabMergeRequestDC | null;
  }
>({
  queryOptions: { retry: 1 },
  queryKey: ({ revision }) => mergeRequestChangesKey(revision),
  queryFn: async ({
    connection,
    project,
    mergeRequestIid,
    revision,
    version,
    detail,
    signal,
  }) => {
    const key = mergeRequestChangesKey(revision);
    const changes = await gitlabApi.getMergeRequestChanges(
      connection,
      project,
      mergeRequestIid,
      version?.id ?? null,
      version,
      signal,
      detail ?? undefined,
      (changes) => {
        // Publish the available files without replacing a complete cached diff
        // during a background refresh.
        if (!signal.aborted && changes.length) {
          queryClient.setQueryData<MergeRequestChangeSnapshot>(
            key,
            (previous) =>
              previous?.complete ? previous : { changes, complete: false },
          );
        }
      },
    );
    return { changes, complete: true };
  },
});

export const createMergeRequestCommitsQuery = defineInfiniteGitlabQuery<
  GitLabCommitDC,
  { projectId: number; iid: number }
>(({ projectId, iid }) => ({
  path: `/projects/${projectId}/merge_requests/${iid}/commits`,
  query: { per_page: 50 },
}));
