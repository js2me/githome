import { queryClient } from 'mobx-tanstack-query/preset';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import {
  getPipelineTestReport,
  getPipelineTestReportSummary,
} from '../endpoints/pipelines/tests/get-test-report';
import type {
  GitLabTestReport,
  GitLabTestReportSummary,
} from '../endpoints/pipelines/tests/types';
import { defineGitlabApiQuery } from './core/define-query';
import { gitlabConnectionKey } from './core/keys';

type Params = { projectId: number; pipelineId: number };

const reportKey = (
  connection: GitLabConnection,
  { projectId, pipelineId }: Params,
) =>
  [
    'pipeline-test-report',
    ...gitlabConnectionKey(connection),
    projectId,
    pipelineId,
  ] as const;

export const createPipelineTestReportSummaryQuery = defineGitlabApiQuery<
  GitLabTestReportSummary,
  Params
>({
  queryKey: ({ connection, ...params }) => [
    ...reportKey(connection, params),
    'summary',
  ],
  queryFn: ({ connection, projectId, pipelineId, signal }) =>
    getPipelineTestReportSummary(connection, projectId, pipelineId, signal),
  queryOptions: { retry: false, staleTime: 15_000 },
});

export const createPipelineTestReportQuery = defineGitlabApiQuery<
  GitLabTestReport,
  Params
>({
  queryKey: ({ connection, ...params }) => [
    ...reportKey(connection, params),
    'cases',
  ],
  queryFn: ({ connection, projectId, pipelineId, signal }) =>
    getPipelineTestReport(connection, projectId, pipelineId, signal),
  queryOptions: { retry: false, staleTime: 15_000 },
});

export const refreshPipelineTestReport = (
  connection: GitLabConnection,
  params: Params,
) => queryClient.invalidateQueries({ queryKey: reportKey(connection, params) });
