import { queryClient } from 'mobx-tanstack-query/preset';
import type {
  GitLabCommitDC,
  GitLabMergeRequestChangeDC,
  GitLabMergeRequestDC,
  GitLabMergeRequestVersionDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab/data-contracts';
import { getMergeRequestDiffStats } from '@/shared/api/gitlab/endpoints/merge-requests/get-merge-request-diff-stats';
import {
  comparePushes,
  type PushComparison,
} from '@/shared/api/gitlab/endpoints/merge-requests/versions/compare-pushes';
import { gitlabApi } from '@/shared/api/gitlab/index';
import {
  defineGitlabApiQuery,
  defineInfiniteGitlabQuery,
} from '@/shared/api/gitlab/queries/core/define-query';
import { gitlabConnectionKey } from '../core/keys';
import { mergeRequestChangesKey } from './diff-key';

export const createMergeRequestVersionsQuery = defineGitlabApiQuery<
  GitLabMergeRequestVersionDC[],
  { project: GitLabProjectDC; mergeRequestIid: number } & {
    revision: string;
    scope: string;
  }
>({
  queryKey: ({ connection, scope, revision }) => [
    'merge-request-versions',
    ...gitlabConnectionKey(connection),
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
  queryKey: ({ connection, revision }) => [
    'merge-request-diff-stats',
    ...gitlabConnectionKey(connection),
    revision,
  ],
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

export const createMergeRequestChangesQuery = defineGitlabApiQuery<
  MergeRequestChangeSnapshot,
  { project: GitLabProjectDC; mergeRequestIid: number } & {
    revision: string;
    version: GitLabMergeRequestVersionDC | null;
    detail: GitLabMergeRequestDC | null;
    comparison?: PushComparison;
  }
>({
  queryOptions: { retry: 1 },
  queryKey: ({ connection, revision }) =>
    mergeRequestChangesKey(connection, revision),
  queryFn: async ({
    connection,
    project,
    mergeRequestIid,
    revision,
    version,
    detail,
    comparison,
    signal,
  }) => {
    if (comparison) {
      const changes = await comparePushes(
        connection,
        project.id,
        comparison,
        signal,
      );
      return { changes, complete: true };
    }
    const key = mergeRequestChangesKey(connection, revision);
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
              previous?.complete ||
              (previous && previous.changes.length >= changes.length)
                ? undefined
                : { changes, complete: false },
          );
        }
      },
      queryClient.getQueryData<MergeRequestChangeSnapshot>(key)?.changes.length,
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
