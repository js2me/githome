import type {
  GithubCiItem,
  GithubWorkflowJob,
} from '@/shared/api/github/workspace/ci/api';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';

export const githubCiLink = (url?: string | null) =>
  url ? parseWebUrl(url)?.href : undefined;

const statusMap: Record<string, string> = {
  failure: 'failed',
  timed_out: 'failed',
  startup_failure: 'failed',
  action_required: 'blocked',
  stale: 'canceled',
  cancelled: 'canceled',
  neutral: 'skipped',
  in_progress: 'running',
  queued: 'pending',
  requested: 'created',
  waiting: 'blocked',
};

export const githubPipelineStatus = ({
  status,
  conclusion,
}: Pick<GithubCiItem, 'status' | 'conclusion'>) => {
  const value = status === 'completed' ? (conclusion ?? status) : status;
  return statusMap[value] ?? value;
};

export const githubPipelineJob = (job: GithubWorkflowJob, stage: string) => {
  const start = Date.parse(job.started_at ?? '');
  const end = Date.parse(job.completed_at ?? '');
  return {
    id: job.id,
    name: job.name,
    // GitHub's REST endpoint returns jobs, without a stage or dependency graph.
    stage,
    status: githubPipelineStatus(job),
    web_url: githubCiLink(job.html_url),
    started_at: job.started_at,
    finished_at: job.completed_at,
    duration:
      Number.isFinite(start) && Number.isFinite(end) && end >= start
        ? (end - start) / 1000
        : undefined,
    runner: job.runner_name ? { name: job.runner_name } : undefined,
  };
};
