import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { GitLabGraphqlError } from '../../../client';
import {
  getPipelineJobSummaries,
  type PipelineJobSummaries,
} from './get-pipeline-job-summaries';
import {
  getPipelineStageStatuses,
  type PipelineStageStatus,
} from './get-pipeline-stage-statuses';

export type PipelineStageSummary =
  | NonNullable<PipelineJobSummaries[number]>
  | { stages: PipelineStageStatus[] };

export const getPipelineStageSummary = async (
  connection: GitLabConnection,
  projectPath: string,
  pipelineId: number,
  signal?: AbortSignal,
): Promise<PipelineStageSummary | null> => {
  try {
    const summaries = await getPipelineJobSummaries(
      connection,
      projectPath,
      [pipelineId],
      signal,
    );
    const summary = summaries[pipelineId];
    if (summary?.jobs.length) return summary;
  } catch (error) {
    if (!(error instanceof GitLabGraphqlError)) throw error;
  }

  // Some GitLab instances expose stage statuses but not individual jobs.
  signal?.throwIfAborted();
  const stages = await getPipelineStageStatuses(
    connection,
    projectPath,
    pipelineId,
    signal,
  );
  return stages.length ? { stages } : null;
};
