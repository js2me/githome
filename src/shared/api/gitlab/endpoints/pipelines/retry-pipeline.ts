import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { gitlabPost } from '../../client';
import type { GitLabPipelineDC } from '../../data-contracts';

export const retryPipeline = (
  connection: GitLabConnection,
  projectId: number | string,
  pipelineId: number,
  signal?: AbortSignal,
): Promise<GitLabPipelineDC> =>
  gitlabPost(
    connection,
    `/projects/${encodeURIComponent(projectId)}/pipelines/${pipelineId}/retry`,
    {},
    signal,
  );
