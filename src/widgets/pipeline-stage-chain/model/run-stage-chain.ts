import {
  type PipelineStatusTone,
  pipelineStatusTone,
} from '@/entities/gitlab-pipelines/model/pipeline-status-tone';
import type { PipelineJobSummary } from '@/shared/api/gitlab/endpoints/pipelines/overview/get-pipeline-job-summaries';
import type { PipelineStageStatus } from '@/shared/api/gitlab/endpoints/pipelines/overview/get-pipeline-stage-statuses';

const tones = [
  'success',
  'running',
  'waiting',
  'manual',
  'blocked',
  'failed',
  'neutral',
] as const;

type StatusCounts = Map<string, number>;
const maxNodes = 5;

type JobLabel = {
  name: string;
  stage: string | null;
  status: 'running' | 'failed' | 'success';
};

const latestJobLabel = (
  jobs: readonly PipelineJobSummary[],
): JobLabel | null => {
  let latest: { label: JobLabel; id: number; time: number } | null = null;
  for (const { id, name, stage, status, startedAt, finishedAt } of jobs) {
    if (
      !name ||
      (status !== 'running' && status !== 'failed' && status !== 'success')
    )
      continue;
    const running = status === 'running';
    const currentRunning = latest?.label.status === 'running';
    if (currentRunning && !running) continue;

    const parsed = Date.parse((running ? startedAt : finishedAt) ?? '');
    const time = Number.isFinite(parsed) ? parsed : -Infinity;
    if (
      !latest ||
      (running && !currentRunning) ||
      time > latest.time ||
      (time === latest.time && id > latest.id)
    ) {
      latest = { label: { name, stage, status }, id, time };
    }
  }
  return latest?.label ?? null;
};

const addStatus = (counts: StatusCounts, status: string, count: number) => {
  counts.set(status, (counts.get(status) ?? 0) + count);
};

const segmentsFor = (counts: StatusCounts) => {
  const grouped = new Map<PipelineStatusTone, [string, number][]>();
  for (const entry of counts) {
    const tone = pipelineStatusTone(entry[0]);
    const statuses = grouped.get(tone) ?? [];
    statuses.push(entry);
    grouped.set(tone, statuses);
  }
  return tones.flatMap((tone) => {
    const statuses = grouped.get(tone);
    if (!statuses) return [];
    statuses.sort(([a], [b]) => a.localeCompare(b));
    return [
      {
        tone,
        statuses,
        count: statuses.reduce((sum, [, count]) => sum + count, 0),
      },
    ];
  });
};

export const buildRunStageChain = (
  jobs: readonly PipelineJobSummary[],
  stageOrder: readonly string[],
) => {
  const uniqueJobs = [...new Map(jobs.map((job) => [job.id, job])).values()];
  const grouped = new Map<string | null, StatusCounts>(
    stageOrder.map((name) => [name, new Map()]),
  );
  for (const job of uniqueJobs) {
    const { status } = job;
    const stageCounts = grouped.get(job.stage) ?? new Map();
    addStatus(stageCounts, status, 1);
    grouped.set(job.stage, stageCounts);
  }
  return buildChain(
    [...grouped].filter(([, counts]) => counts.size > 0),
    latestJobLabel(uniqueJobs),
  );
};

export const buildStageStatusChain = (stages: readonly PipelineStageStatus[]) =>
  buildChain(
    stages.map(({ name, status }) => [name, new Map([[status, 1]])]),
    null,
  );

const buildChain = (
  populated: [string | null, StatusCounts][],
  jobLabel: JobLabel | null,
) => {
  const hidden =
    populated.length > maxNodes ? populated.splice(maxNodes - 1) : [];
  const stages = populated.map(([name, counts]) => ({
    name,
    segments: segmentsFor(counts),
  }));
  const overflowCounts: StatusCounts = new Map();
  for (const [, counts] of hidden) {
    for (const [status, count] of counts)
      addStatus(overflowCounts, status, count);
  }
  const overflow = hidden.length
    ? {
        names: hidden.map(([name]) => name),
        segments: segmentsFor(overflowCounts),
      }
    : null;
  return { stages, overflow, jobLabel };
};
