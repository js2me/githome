import { fetchGitlabJson } from '@/shared/api/gitlab/client';
import type {
  GitLabJobDC,
  GitLabMergeRequestDC,
  GitLabPipelineDC,
  GitLabPipelineGraphMetadataDC,
  GitLabPipelineSummaryDC,
  GitLabPipelineUserDC,
} from '@/shared/api/gitlab/data-contracts';
import {
  getPipelineJobSummaries,
  type PipelineJobSummaries,
} from '@/shared/api/gitlab/endpoints/pipelines/overview/get-pipeline-job-summaries';
import {
  getPipelineStageSummary,
  type PipelineStageSummary,
} from '@/shared/api/gitlab/endpoints/pipelines/overview/get-pipeline-stage-summary';
import { gitlabApi } from '@/shared/api/gitlab/index';
import {
  defineGitlabApiQuery,
  defineGitlabQuery,
  defineInfiniteGitlabQuery,
} from '@/shared/api/gitlab/queries/core/define-query';
import { gitlabConnectionKey } from './core/keys';

export const createPipelineJobSummariesQuery = defineGitlabApiQuery<
  PipelineJobSummaries,
  { projectPath: string; pipelineIds: number[] }
>({
  queryKey: ({ connection, projectPath, pipelineIds }) => [
    'pipeline-stage-job-summaries',
    ...gitlabConnectionKey(connection),
    projectPath,
    pipelineIds,
  ],
  queryFn: ({ connection, projectPath, pipelineIds, signal }) =>
    getPipelineJobSummaries(connection, projectPath, pipelineIds, signal),
  queryOptions: { staleTime: 10_000, retry: false },
});

export const createPipelineJobsQuery = defineGitlabApiQuery<
  GitLabJobDC[],
  { projectId: number; pipelineId: number }
>({
  queryKey: ({ connection, projectId, pipelineId }) => [
    'pipeline-jobs',
    ...gitlabConnectionKey(connection),
    projectId,
    pipelineId,
  ],
  queryFn: ({ connection, projectId, pipelineId, signal }) =>
    gitlabApi.getPipelineJobs(connection, projectId, pipelineId, signal),
});

export const createPipelineGraphMetadataQuery = defineGitlabApiQuery<
  GitLabPipelineGraphMetadataDC,
  { projectPath: string; pipelineId: number }
>({
  queryKey: ({ connection, projectPath, pipelineId }) => [
    'pipeline-graph-metadata',
    ...gitlabConnectionKey(connection),
    projectPath,
    pipelineId,
  ],
  queryFn: ({ connection, projectPath, pipelineId, signal }) =>
    gitlabApi.getPipelineGraphMetadata(
      connection,
      projectPath,
      pipelineId,
      signal,
    ),
  queryOptions: { retry: false },
});

export const createPipelineJobHistoryQuery = defineGitlabApiQuery<
  GitLabJobDC[],
  { projectPath: string; pipelineId: number }
>({
  queryKey: ({ connection, projectPath, pipelineId }) => [
    'pipeline-job-history',
    ...gitlabConnectionKey(connection),
    projectPath,
    pipelineId,
  ],
  queryFn: ({ connection, projectPath, pipelineId, signal }) =>
    gitlabApi.getPipelineJobHistory(
      connection,
      projectPath,
      pipelineId,
      signal,
    ),
  queryOptions: { retry: false },
});

export const createPipelineJobTraceQuery = defineGitlabApiQuery<
  string,
  { projectId: number; jobId: number }
>({
  queryKey: ({ connection, projectId, jobId }) => [
    'pipeline-job-trace',
    ...gitlabConnectionKey(connection),
    projectId,
    jobId,
  ],
  queryFn: ({ connection, projectId, jobId, signal }) =>
    gitlabApi.getPipelineJobTrace(connection, projectId, jobId, signal),
});

export const createPipelineStageOrderQuery = defineGitlabApiQuery<
  string[],
  { projectPath: string; pipelineId: number }
>({
  queryKey: ({ connection, projectPath, pipelineId }) => [
    'pipeline-stage-order',
    ...gitlabConnectionKey(connection),
    projectPath,
    pipelineId,
  ],
  queryFn: ({ connection, projectPath, pipelineId, signal }) =>
    gitlabApi.getPipelineStages(connection, projectPath, pipelineId, signal),
  queryOptions: { staleTime: 300_000, retry: false },
});

export const createPipelineMergeRequestDetailsQuery = defineGitlabApiQuery<
  Record<number, GitLabMergeRequestDC | null>,
  { projectId: number; iids: number[] }
>({
  queryKey: ({ connection, projectId, iids }) =>
    [
      'pipeline-merge-request-details',
      ...gitlabConnectionKey(connection),
      projectId,
      iids,
    ] as const,
  queryFn: async ({ connection, projectId, iids, signal }) => {
    const results = await Promise.all(
      iids.map(async (iid) => {
        try {
          const mergeRequest = await fetchGitlabJson<GitLabMergeRequestDC>(
            connection,
            `/projects/${projectId}/merge_requests/${iid}`,
            { signal },
          );
          return [iid, mergeRequest] as const;
        } catch {
          return [iid, null] as const;
        }
      }),
    );

    return Object.fromEntries(results);
  },
});

export const createPipelineUsersQuery = defineGitlabApiQuery<
  Record<number, GitLabPipelineUserDC | undefined>,
  { projectPath: string; pipelineIds: number[] }
>({
  queryKey: ({ connection, projectPath, pipelineIds }) => [
    'pipeline-users',
    ...gitlabConnectionKey(connection),
    projectPath,
    pipelineIds,
  ],
  queryFn: ({ connection, projectPath, pipelineIds, signal }) =>
    gitlabApi.getPipelineUsers(connection, projectPath, pipelineIds, signal),
  queryOptions: { staleTime: 300_000, retry: false },
});

export const createPipelineQuery = defineGitlabQuery<
  GitLabPipelineDC,
  { projectId: number; pipelineId: number }
>(({ projectId, pipelineId }) => ({
  path: `/projects/${projectId}/pipelines/${pipelineId}`,
}));

export const createRecentProjectPipelinesQuery = defineGitlabQuery<
  GitLabPipelineSummaryDC[],
  { projectId: number }
>(({ projectId }) => ({
  path: `/projects/${projectId}/pipelines`,
  query: { order_by: 'id', sort: 'desc', per_page: 3 },
}));

export const createProjectPipelinesQuery = defineInfiniteGitlabQuery<
  GitLabPipelineDC,
  {
    projectId: number;
    status?: string;
    ref?: string;
    // GitLab returns only the latest run for each tag in this scope.
    scope?: 'tags';
    source?: string;
    username?: string;
  }
>(({ projectId, status, ref, scope, source, username }) => ({
  path: `/projects/${projectId}/pipelines`,
  query: {
    order_by: 'id',
    sort: 'desc',
    per_page: 20,
    status,
    ref,
    scope,
    source,
    username,
  },
}));

export const createBranchPipelinesQuery = defineGitlabQuery<
  GitLabPipelineSummaryDC[],
  { projectId: number; ref: string; sha: string }
>(({ projectId, ref, sha }) => ({
  path: `/projects/${projectId}/pipelines`,
  query: { scope: 'branches', ref, sha, order_by: 'id', sort: 'desc' },
}));

export const createMergeRequestPipelinesQuery = defineInfiniteGitlabQuery<
  GitLabPipelineSummaryDC,
  { projectId: number; iid: number }
>(({ projectId, iid }) => ({
  path: `/projects/${projectId}/merge_requests/${iid}/pipelines`,
  query: { per_page: 30 },
}));

export const createTagPipelinesQuery = defineGitlabQuery<
  GitLabPipelineSummaryDC[],
  { projectId: number; ref: string; sha?: string }
>(({ projectId, ref, sha }) => ({
  path: `/projects/${projectId}/pipelines`,
  query: { scope: 'tags', ref, sha, order_by: 'id', sort: 'desc', per_page: 1 },
}));

export const createPipelineStageSummaryQuery = defineGitlabApiQuery<
  PipelineStageSummary | null,
  { projectPath: string; pipelineId: number }
>({
  queryKey: ({ connection, projectPath, pipelineId }) => [
    'pipeline-stage-summary',
    ...gitlabConnectionKey(connection),
    projectPath,
    pipelineId,
  ],
  queryFn: ({ connection, projectPath, pipelineId, signal }) =>
    getPipelineStageSummary(connection, projectPath, pipelineId, signal),
  queryOptions: { staleTime: 10_000, refetchInterval: 15_000, retry: false },
});
