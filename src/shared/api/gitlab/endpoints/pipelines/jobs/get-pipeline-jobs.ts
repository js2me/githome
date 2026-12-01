import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { GitLabApiError } from '../../../client';
import type { GitLabJobDC } from '../../../data-contracts';
import { fetchPaginatedItems } from '../../../fetch-paginated-items';

const getTriggerJobs = async (
  connection: GitLabConnection,
  path: string,
  signal?: AbortSignal,
) => {
  try {
    return await fetchPaginatedItems<GitLabJobDC>(
      connection,
      `${path}/bridges`,
      {},
      signal,
    );
  } catch (error) {
    if (!(error instanceof GitLabApiError) || error.status !== 404) throw error;
    // GitLab 19.2 introduced /trigger_jobs as the successor to /bridges.
    return fetchPaginatedItems<GitLabJobDC>(
      connection,
      `${path}/trigger_jobs`,
      {},
      signal,
    );
  }
};

export const getPipelineJobs = async (
  connection: GitLabConnection,
  projectId: number,
  pipelineId: number,
  signal?: AbortSignal,
): Promise<GitLabJobDC[]> => {
  const path = `/projects/${projectId}/pipelines/${pipelineId}`;
  const [jobs, triggers] = await Promise.all([
    fetchPaginatedItems<GitLabJobDC>(
      connection,
      `${path}/jobs`,
      { include_retried: false },
      signal,
    ),
    getTriggerJobs(connection, path, signal),
  ]);
  const byId = new Map(jobs.map((job) => [job.id, job]));
  for (const trigger of triggers)
    byId.set(trigger.id, {
      ...byId.get(trigger.id),
      ...trigger,
      kind: 'trigger',
    });
  return [...byId.values()];
};
