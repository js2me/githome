import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { gitlabGraphql } from '../../../client';
import { type ConnectionPage, nextCursor } from '../graph/graphql';
import { globalIdNumber } from '../graph/normalize';

export interface PipelineJobSummary {
  id: number;
  status: string;
  name: string | null;
  finishedAt: string | null;
}

type JobNode = Omit<PipelineJobSummary, 'id'> & { id: string };

type Result = {
  project?: Record<string, { jobs?: ConnectionPage<JobNode> | null } | null>;
};

export type PipelineJobSummaries = Record<
  number,
  PipelineJobSummary[] | undefined
>;

// GitLab charges GraphQL complexity per field and per requested connection item.
const batchSize = 4;
const jobsPerRequest = 40;

export const getPipelineJobSummaries = async (
  connection: GitLabConnection,
  projectPath: string,
  pipelineIds: readonly number[],
  signal?: AbortSignal,
): Promise<PipelineJobSummaries> => {
  const summaries: PipelineJobSummaries = {};
  for (let start = 0; start < pipelineIds.length; start += batchSize) {
    let pending = pipelineIds.slice(start, start + batchSize).map((id) => ({
      id,
      after: null as string | null,
      cursors: new Set<string>(),
    }));

    while (pending.length > 0) {
      signal?.throwIfAborted();
      const variables: Record<string, string | null> = { path: projectPath };
      const declarations = ['$path: ID!'];
      const first = Math.floor(jobsPerRequest / pending.length);
      const fields = pending.map(({ id, after }, index) => {
        const run = `run${index}`;
        const cursor = `after${index}`;
        declarations.push(`$${run}: CiPipelineID!, $${cursor}: String`);
        variables[run] = `gid://gitlab/Ci::Pipeline/${id}`;
        variables[cursor] = after;
        return `${run}: pipeline(id: $${run}) {
          jobs(first: ${first}, after: $${cursor}, retried: false) {
            nodes { id status name finishedAt }
            pageInfo { hasNextPage endCursor }
          }
        }`;
      });
      const result = await gitlabGraphql<Result>(
        connection,
        `query PipelineJobSummaries(${declarations.join(', ')}) {
          project(fullPath: $path) { ${fields.join('\n')} }
        }`,
        variables,
        signal,
      );
      pending = pending.flatMap(({ id, cursors }, index) => {
        const page = result.project?.[`run${index}`]?.jobs;
        if (!page) {
          delete summaries[id];
          return [];
        }
        summaries[id] ??= [];
        const jobs = summaries[id];
        for (const node of page.nodes) {
          const jobId = globalIdNumber(node?.id);
          if (node?.status && jobId) {
            jobs.push({
              id: jobId,
              status: node.status.toLowerCase(),
              name: node.name ?? null,
              finishedAt: node.finishedAt ?? null,
            });
          }
        }
        const after = nextCursor(page, cursors);
        return after ? [{ id, after, cursors }] : [];
      });
    }
  }
  return summaries;
};
