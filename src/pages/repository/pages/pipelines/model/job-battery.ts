import { isPipelineActive } from '@/entities/gitlab-pipelines/model/is-pipeline-active';
import type { PipelineJobSummary } from '@/shared/api/gitlab/endpoints/pipelines/overview/get-pipeline-job-summaries';

const tones = [
  'success',
  'running',
  'waiting',
  'manual',
  'failed',
  'neutral',
] as const;

export const jobTone = (status: string) => {
  if (status === 'success') return 'success';
  if (status === 'failed') return 'failed';
  if (status === 'manual' || status === 'blocked') return 'manual';
  if (status === 'running') return 'running';
  if (isPipelineActive(status)) return 'waiting';
  return 'neutral';
};

export const buildJobBattery = (jobs: readonly PipelineJobSummary[]) => {
  const uniqueJobs = [...new Map(jobs.map((job) => [job.id, job])).values()];
  const grouped = new Map<ReturnType<typeof jobTone>, Map<string, number>>();
  let lastSuccessfulJob: PipelineJobSummary | undefined;
  let latestFinish = -Infinity;
  for (const job of uniqueJobs) {
    const { status } = job;
    const tone = jobTone(status);
    const counts = grouped.get(tone) ?? new Map();
    counts.set(status, (counts.get(status) ?? 0) + 1);
    grouped.set(tone, counts);
    if (status === 'success' && job.name) {
      const timestamp = Date.parse(job.finishedAt ?? '');
      const finished = Number.isFinite(timestamp) ? timestamp : -Infinity;
      if (
        !lastSuccessfulJob ||
        finished > latestFinish ||
        (finished === latestFinish && job.id > lastSuccessfulJob.id)
      ) {
        lastSuccessfulJob = job;
        latestFinish = finished;
      }
    }
  }
  const segments = tones.flatMap((tone) => {
    const counts = grouped.get(tone);
    if (!counts) return [];
    const statuses = [...counts].sort(([a], [b]) => a.localeCompare(b));
    return [
      {
        tone,
        statuses,
        count: statuses.reduce((sum, [, count]) => sum + count, 0),
      },
    ];
  });
  return { segments, lastSuccessfulJob };
};
