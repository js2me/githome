import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import {
  GitLabGraphqlError,
  gitlabGraphql,
  normalizeGitlabBaseUrl,
} from '../../../client';
import type { GitLabPipelineGraphMetadataDC } from '../../../data-contracts';
import {
  type GraphJobNode,
  type GraphPage,
  graphQuery,
  type JobNeedsPage,
  jobNeedsQuery,
  nextCursor,
} from './graphql';
import {
  globalIdNumber,
  normalizeGraphJob,
  normalizePipelineRelation,
} from './normalize';

import { statusAction } from './status-action';

const getAllNeeds = async (
  connection: GitLabConnection,
  variables: { path: string; id: string },
  node: GraphJobNode,
  signal?: AbortSignal,
) => {
  if (!node.needs || !node.id) return;
  const seen = new Set<string>();
  const names = new Set<string>();
  let page = node.needs;
  for (;;) {
    for (const need of page.nodes) if (need?.name) names.add(need.name);
    const after = nextCursor(page, seen);
    if (!after) return [...names];
    const data: JobNeedsPage = await gitlabGraphql<JobNeedsPage>(
      connection,
      jobNeedsQuery,
      { ...variables, job: node.id, after },
      signal,
    );
    const next = data.project?.pipeline?.job?.needs;
    if (!next) return [...names];
    page = next;
  }
};

const missingManualConfirmation = (error: unknown) =>
  error instanceof GitLabGraphqlError &&
  error.errors.every(
    (entry) =>
      (entry.extensions?.code === 'undefinedField' ||
        /doesn.t exist|Cannot query field/i.test(entry.message)) &&
      (entry.extensions?.fieldName === 'confirmationMessage' ||
        entry.message.includes('confirmationMessage')),
  );

type GraphPipeline = NonNullable<NonNullable<GraphPage['project']>['pipeline']>;

const appendStages = (
  result: GitLabPipelineGraphMetadataDC,
  stages: GraphPipeline['stages'],
  seen: Set<string>,
) => {
  for (const stage of stages?.nodes ?? []) {
    const name = stage?.name;
    if (!name || seen.has(name)) continue;
    seen.add(name);
    result.stageOrder.push(name);
    if (stage.detailedStatus !== undefined)
      result.stageActions[name] =
        statusAction(stage.detailedStatus?.action) === 'play' ? 'play' : null;
  }
};

const appendJobs = async (
  result: GitLabPipelineGraphMetadataDC,
  jobs: GraphPipeline['jobs'],
  connection: GitLabConnection,
  baseUrl: string,
  variables: { path: string; id: string },
  signal?: AbortSignal,
) => {
  for (const node of jobs?.nodes ?? []) {
    if (!node) continue;
    const needs = await getAllNeeds(connection, variables, node, signal);
    const job = normalizeGraphJob(node, baseUrl, needs);
    if (!job || job.id in result.jobs) continue;
    result.graphJobs.push(job);
    const {
      action,
      manual_confirmation,
      scheduling_type,
      downstream_pipeline,
    } = job;
    result.jobs[job.id] = {
      action,
      manual_confirmation,
      needs,
      scheduling_type,
      ...(downstream_pipeline ? { downstream_pipeline } : {}),
    };
  }
};

export const getPipelineGraphMetadata = async (
  connection: GitLabConnection,
  projectPath: string,
  pipelineId: number,
  signal?: AbortSignal,
): Promise<GitLabPipelineGraphMetadataDC> => {
  const baseUrl = `${normalizeGitlabBaseUrl(connection.gitlabUrl)}/`;
  const variables = {
    path: projectPath,
    id: `gid://gitlab/Ci::Pipeline/${pipelineId}`,
  };
  const result: GitLabPipelineGraphMetadataDC = {
    jobs: {},
    graphJobs: [],
    stageOrder: [],
    stageActions: Object.create(null),
    upstream: null,
  };
  let jobsAfter: string | null = null;
  let manualAfter: string | null = null;
  const manualCursors = new Set<string>();
  const manualIds = new Set<number>();
  let stagesAfter: string | null = null;
  let firstPage = true;
  let withConfirmation = true;
  const jobCursors = new Set<string>();
  const stageCursors = new Set<string>();
  const seenStages = new Set<string>();

  do {
    signal?.throwIfAborted();
    let data: GraphPage;
    try {
      data = await gitlabGraphql<GraphPage>(
        connection,
        graphQuery(withConfirmation),
        {
          ...variables,
          jobsAfter,
          stagesAfter,
          manualAfter,
          fetchManual: firstPage || Boolean(manualAfter),
          fetchJobs: firstPage || Boolean(jobsAfter),
          fetchStages: firstPage || Boolean(stagesAfter),
          firstPage,
        },
        signal,
      );
    } catch (error) {
      if (!withConfirmation || !missingManualConfirmation(error)) throw error;
      withConfirmation = false;
      continue;
    }
    const pipeline = data.project?.pipeline;
    if (!pipeline) break;
    if (firstPage) {
      result.totalJobs = pipeline.totalJobs;
      result.upstream = normalizePipelineRelation(
        pipeline.upstream,
        baseUrl,
        pipeline.sourceJob?.name,
      );
    }
    appendStages(result, pipeline.stages, seenStages);
    await appendJobs(
      result,
      pipeline.jobs,
      connection,
      baseUrl,
      variables,
      signal,
    );

    for (const node of pipeline.manualJobs?.nodes ?? []) {
      const id = globalIdNumber(node?.id);
      if (id) manualIds.add(id);
    }
    manualAfter = nextCursor(pipeline.manualJobs, manualCursors);
    firstPage = false;
    jobsAfter = nextCursor(pipeline.jobs, jobCursors);
    stagesAfter = nextCursor(pipeline.stages, stageCursors);
  } while (firstPage || jobsAfter || stagesAfter || manualAfter);

  for (const job of result.graphJobs) {
    job.manual = manualIds.has(job.id);
    result.jobs[job.id].manual = job.manual;
  }
  return result;
};
