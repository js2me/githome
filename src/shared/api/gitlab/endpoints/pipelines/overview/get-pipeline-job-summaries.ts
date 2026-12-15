import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { gitlabGraphql } from '../../../client';
import {
  type ConnectionPage,
  type NamedNode,
  nextCursor,
} from '../graph/graphql';
import { globalIdNumber } from '../graph/normalize';

export interface PipelineJobSummary {
  id: number;
  status: string;
  stage: string | null;
  name: string | null;
  startedAt: string | null;
  finishedAt: string | null;
}

type JobNode = Partial<
  Pick<PipelineJobSummary, 'name' | 'startedAt' | 'finishedAt'>
> & {
  id: string;
  status: string | null;
  stage?: NamedNode | null;
};

type RunPage = {
  jobs?: ConnectionPage<JobNode> | null;
  stages?: ConnectionPage<NamedNode> | null;
};

type Result = {
  project?: Record<string, RunPage | null>;
};

export type PipelineJobSummaries = Record<
  number,
  { jobs: PipelineJobSummary[]; stageOrder: string[] } | undefined
>;

type Cursor = { after: string | null; seen: Set<string> };
type PendingRun = { id: number; jobs: Cursor | null; stages: Cursor | null };

const connectionCursor = (): Cursor => ({ after: null, seen: new Set() });

const advance = <T>(
  cursor: Cursor | null,
  page: ConnectionPage<T> | null | undefined,
): Cursor | null => {
  if (!cursor) return null;
  const after = nextCursor(page, cursor.seen);
  return after ? { ...cursor, after } : null;
};

const appendJobs = (
  jobs: PipelineJobSummary[],
  page: ConnectionPage<JobNode> | null | undefined,
) => {
  for (const node of page?.nodes ?? []) {
    const id = globalIdNumber(node?.id);
    if (!id || !node?.status) continue;
    jobs.push({
      id,
      status: node.status.toLowerCase(),
      stage: node.stage?.name ?? null,
      name: node.name ?? null,
      startedAt: node.startedAt ?? null,
      finishedAt: node.finishedAt ?? null,
    });
  }
};

const appendStages = (
  stages: string[],
  page: ConnectionPage<NamedNode> | null | undefined,
) => {
  for (const node of page?.nodes ?? []) {
    if (node?.name) stages.push(node.name);
  }
};

// Bound both connections because GitLab charges complexity per requested item.
const batchSize = 4;
const itemsPerConnection = 24;

export const getPipelineJobSummaries = async (
  connection: GitLabConnection,
  projectPath: string,
  pipelineIds: readonly number[],
  signal?: AbortSignal,
  onProgress?: (completed: PipelineJobSummaries) => void,
): Promise<PipelineJobSummaries> => {
  const summaries: PipelineJobSummaries = {};
  for (let start = 0; start < pipelineIds.length; start += batchSize) {
    let pending: PendingRun[] = pipelineIds
      .slice(start, start + batchSize)
      .map((id) => ({
        id,
        jobs: connectionCursor(),
        stages: connectionCursor(),
      }));

    while (pending.length > 0) {
      signal?.throwIfAborted();
      const variables: Record<string, string | null> = { path: projectPath };
      const declarations = ['$path: ID!'];
      const first = Math.floor(itemsPerConnection / pending.length);
      const fields = pending.map(({ id, jobs, stages }, index) => {
        const run = `run${index}`;
        declarations.push(`$${run}: CiPipelineID!`);
        variables[run] = `gid://gitlab/Ci::Pipeline/${id}`;
        const connections = [];
        if (jobs) {
          const cursor = `after${index}`;
          declarations.push(`$${cursor}: String`);
          variables[cursor] = jobs.after;
          connections.push(`jobs(first: ${first}, after: $${cursor}, retried: false) {
            nodes { id status name startedAt finishedAt stage { name } }
            pageInfo { hasNextPage endCursor }
          }`);
        }
        if (stages) {
          const cursor = `stagesAfter${index}`;
          declarations.push(`$${cursor}: String`);
          variables[cursor] = stages.after;
          connections.push(`stages(first: ${first}, after: $${cursor}) {
            nodes { name }
            pageInfo { hasNextPage endCursor }
          }`);
        }
        return `${run}: pipeline(id: $${run}) { ${connections.join('\n')} }`;
      });
      const result = await gitlabGraphql<Result>(
        connection,
        `query PipelineJobSummaries(${declarations.join(', ')}) {
          project(fullPath: $path) { ${fields.join('\n')} }
        }`,
        variables,
        signal,
      );
      signal?.throwIfAborted();
      const completed: PipelineJobSummaries = {};
      pending = pending.flatMap(({ id, jobs, stages }, index) => {
        const run = result.project?.[`run${index}`];
        if (!run || (jobs && !run.jobs)) {
          delete summaries[id];
          completed[id] = undefined;
          return [];
        }
        const summary = summaries[id] ?? { jobs: [], stageOrder: [] };
        summaries[id] = summary;
        if (jobs) appendJobs(summary.jobs, run.jobs);
        if (stages) appendStages(summary.stageOrder, run.stages);
        const next = {
          id,
          jobs: advance(jobs, run.jobs),
          stages: advance(stages, run.stages),
        };
        if (next.jobs || next.stages) return [next];
        // Both connections must be complete for the stage order and ratios.
        completed[id] = summary;
        return [];
      });
      if (Object.keys(completed).length) onProgress?.(completed);
    }
  }
  return summaries;
};
