import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { gitlabGraphql, normalizeGitlabBaseUrl } from '../../../client';
import type { GitLabJobDC } from '../../../data-contracts';
import { type GraphPage, jobHistoryQuery, nextCursor } from './graphql';
import { normalizeGraphJob } from './normalize';

export const getPipelineJobHistory = async (
  connection: GitLabConnection,
  projectPath: string,
  pipelineId: number,
  signal?: AbortSignal,
): Promise<GitLabJobDC[]> => {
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
