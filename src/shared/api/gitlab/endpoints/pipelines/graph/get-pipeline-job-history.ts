import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { gitlabGraphql, normalizeGitlabBaseUrl } from '../../../client';
import type { GitLabJobDC } from '../../../data-contracts';
import { fetchPaginatedItems } from '../../../fetch-paginated-items';
import { type GraphPage, jobHistoryQuery, nextCursor } from './graphql';
import { normalizeGraphJob } from './normalize';

const getGraphJobHistory = async (
  connection: GitLabConnection,
  projectPath: string,
  pipelineId: number,
  signal?: AbortSignal,
): Promise<GitLabJobDC[] | null> => {
  const baseUrl = `${normalizeGitlabBaseUrl(connection.gitlabUrl)}/`;
  const jobs = new Map<number, GitLabJobDC>();
  const seenCursors = new Set<string>();
  let after: string | null = null;

  do {
    signal?.throwIfAborted();
    const data: GraphPage = await gitlabGraphql(
      connection,
      jobHistoryQuery,
      {
        path: projectPath,
        id: `gid://gitlab/Ci::Pipeline/${pipelineId}`,
        after,
      },
      signal,
    );
    signal?.throwIfAborted();
    const page = data.project?.pipeline?.jobs;
    if (!page) return null;
    for (const node of page?.nodes ?? []) {
      if (!node) continue;
      const job = normalizeGraphJob(node, baseUrl, undefined);
      if (job && !jobs.has(job.id))
        jobs.set(job.id, job.retried ? { ...job, action: null } : job);
    }
    after = nextCursor(page, seenCursors);
  } while (after);

  return [...jobs.values()];
};

export const getPipelineJobHistory = async (
  connection: GitLabConnection,
  projectPath: string,
  pipelineId: number,
  signal?: AbortSignal,
): Promise<GitLabJobDC[]> => {
  try {
    const history = await getGraphJobHistory(
      connection,
      projectPath,
      pipelineId,
      signal,
    );
    if (history) return history;
  } catch {
    signal?.throwIfAborted();
  }

  // Older GitLab instances may not expose all of the GraphQL job fields.
  const jobs = await fetchPaginatedItems<GitLabJobDC>(
    connection,
    `/projects/${encodeURIComponent(projectPath)}/pipelines/${pipelineId}/jobs`,
    { include_retried: true },
    signal,
  );
  const key = ({ stage, name }: GitLabJobDC) => JSON.stringify([stage, name]);
  const latest = new Map<string, number>();
  for (const job of jobs) {
    const name = key(job);
    latest.set(name, Math.max(latest.get(name) ?? 0, job.id));
  }
  return jobs.map((job) =>
    job.retried || job.id !== latest.get(key(job))
      ? { ...job, retried: true, action: null }
      : job,
  );
};
