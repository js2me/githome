import type {
  GitLabJobDC,
  GitLabPipelineGraphMetadataDC,
} from '@/shared/api/gitlab';

export interface PipelineStage {
  stage: string;
  jobs: GitLabJobDC[];
}

export interface PipelineDependency {
  from: number;
  to: number;
}

export function mergePipelineGraphJobs(
  jobs: readonly GitLabJobDC[],
  metadata?: GitLabPipelineGraphMetadataDC,
) {
  if (!metadata) return jobs;
  const graphById = new Map(metadata.graphJobs.map((job) => [job.id, job]));
  const ids = new Set(jobs.map(({ id }) => id));
  const names = new Set(jobs.map(({ stage, name }) => `${stage}\0${name}`));
  return [
    ...jobs.map((job) => {
      const graph = graphById.get(job.id);
      return {
        ...job,
        ...metadata.jobs[job.id],
        ...(graph && graph.status !== job.status ? { action: null } : {}),
      };
    }),
    ...metadata.graphJobs.filter(
      ({ id, stage, name }) => !ids.has(id) && !names.has(`${stage}\0${name}`),
    ),
  ];
}

export function mergePipelineJobHistory(
  latest: readonly GitLabJobDC[],
  attempts: readonly GitLabJobDC[],
): GitLabJobDC[] {
  const jobs = new Map(latest.map((job) => [job.id, job]));
  for (const attempt of attempts) {
    if (!jobs.has(attempt.id))
      jobs.set(attempt.id, { ...attempt, action: null });
  }
  return [...jobs.values()].sort((a, b) => b.id - a.id);
}

export function groupPipelineStages(
  jobs: readonly GitLabJobDC[],
  order: readonly string[],
  locale: string,
): PipelineStage[] {
  const stages = new Map<string, GitLabJobDC[]>(
    order.map((stage) => [stage, []]),
  );
  // REST orders by descending job ID. Use creation order only for stages
  // absent from the GraphQL response or on older GitLab instances.
  for (const job of [...jobs].sort((a, b) => a.id - b.id)) {
    const stage = stages.get(job.stage);
    if (stage) stage.push(job);
    else stages.set(job.stage, [job]);
  }
  const collator = new Intl.Collator(locale, { numeric: true });
  return [...stages]
    .filter(([, jobs]) => jobs.length)
    .map(([stage, jobs]) => ({
      stage,
      jobs: jobs.sort((a, b) => collator.compare(a.name, b.name)),
    }));
}

export function pipelineDependencyLayout(stages: readonly PipelineStage[]) {
  const jobs = stages.flatMap(({ jobs }) => jobs);
  const byName = new Map(jobs.map((job) => [job.name, job]));
  const predecessors = new Map<number, number[]>();
  const dependencies: PipelineDependency[] = [];
  let previous: number[] = [];
  for (const stage of stages) {
    for (const job of stage.jobs) {
      const explicit = [...new Set(job.needs)].flatMap((name) => {
        const needed = byName.get(name);
        return needed && needed.id !== job.id ? [needed.id] : [];
      });
      for (const from of explicit) dependencies.push({ from, to: job.id });
      predecessors.set(
        job.id,
        explicit.length ||
          job.scheduling_type?.toLowerCase() === 'dag' ||
          (job.needs && job.scheduling_type == null)
          ? explicit
          : previous,
      );
    }
    previous = stage.jobs.map(({ id }) => id);
  }

  const layers = new Map<number, number>();
  const visiting = new Set<number>();
  function layer(id: number): number {
    const cached = layers.get(id);
    if (cached !== undefined) return cached;
    // GitLab rejects cycles in valid pipelines. Guard against inconsistent
    // data during a refresh so that the available jobs still render.
    if (visiting.has(id)) return 0;
    visiting.add(id);
    let result = 0;
    for (const parent of predecessors.get(id) ?? [])
      result = Math.max(result, layer(parent) + 1);
    visiting.delete(id);
    layers.set(id, result);
    return result;
  }

  const columns: GitLabJobDC[][] = [];
  for (const job of jobs) {
    const index = layer(job.id);
    columns[index] ??= [];
    columns[index].push(job);
  }
  return { columns: columns.filter(Boolean), dependencies };
}
