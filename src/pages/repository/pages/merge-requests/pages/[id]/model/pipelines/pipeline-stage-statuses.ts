import {
  getPipelineStageStatuses,
  type PipelineStageStatus,
} from '@/shared/api/gitlab/endpoints/pipelines/overview/get-pipeline-stage-statuses';
import { defineGitlabApiQuery } from '@/shared/api/gitlab/queries/core/define-query';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';

export const createPipelineStageStatusesQuery = defineGitlabApiQuery<
  PipelineStageStatus[],
  { projectPath: string; pipelineId: number }
>({
  queryKey: ({ connection, projectPath, pipelineId }) => [
    'pipeline-stage-statuses',
    ...gitlabConnectionKey(connection),
    projectPath,
    pipelineId,
  ],
  queryFn: ({ connection, projectPath, pipelineId, signal }) =>
    getPipelineStageStatuses(connection, projectPath, pipelineId, signal),
  queryOptions: { staleTime: 10_000, refetchInterval: 15_000, retry: false },
});
