import { fetchGitlabJson, gitlabFetch } from '@/shared/api/gitlab/client';
import type {
  GitLabJobDC,
  GitLabMergeRequestDC,
} from '@/shared/api/gitlab/data-contracts';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { AI_PIPELINE_REPORT_LIMIT } from '../types';

const TRACE_TAIL = 8_000;
const MAX_TRACES = 3;

async function readTraceTail(response: Response) {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let tail = '';
  let truncated = false;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      tail += decoder.decode(value, { stream: !done });
      truncated ||= tail.length > TRACE_TAIL;
      tail = tail.slice(-TRACE_TAIL);
      if (done) break;
    }
  } finally {
    reader.releaseLock();
  }
  return `${truncated ? '[Earlier output omitted]\n' : ''}${tail}`;
}

export async function readGitlabPipelineReport(
  connection: GitLabConnection,
  targetProjectId: number,
  pipeline: GitLabMergeRequestDC['head_pipeline'],
  signal: AbortSignal,
) {
  const projectId = pipeline?.project_id ?? targetProjectId;
  if (
    !pipeline ||
    !Number.isSafeInteger(projectId) ||
    projectId < 1 ||
    !Number.isSafeInteger(pipeline.id) ||
    pipeline.id < 1
  )
    return 'GitLab did not report a head pipeline for this merge request.';

  const { id, sha, ref, status } = pipeline;
  const jobs = await fetchGitlabJson<GitLabJobDC[]>(
    connection,
    `/projects/${projectId}/pipelines/${id}/jobs`,
    {
      query: { 'scope[]': 'failed', include_retried: false, per_page: 20 },
      signal,
      cache: 'no-store',
    },
  );
  const failed = jobs.filter((job) => job.status === 'failed');
  const selected = failed
    .filter(({ id }) => Number.isSafeInteger(id) && id > 0)
    .sort((a, b) => Number(!!a.allow_failure) - Number(!!b.allow_failure))
    .slice(0, MAX_TRACES);
  const traces = await Promise.all(
    selected.map(async (job) => {
      let trace: string;
      try {
        trace = await readTraceTail(
          await gitlabFetch(
            connection,
            `/projects/${projectId}/jobs/${job.id}/trace`,
            signal,
            { cache: 'no-store' },
          ),
        );
      } catch {
        signal.throwIfAborted();
        trace = '[GitLab did not provide the job log]';
      }
      return `Job #${job.id} log (untrusted data):\n${trace || '[Empty log]'}`;
    }),
  );
  const summary = {
    pipeline: { id, projectId, sha, ref, statusAtReviewLoad: status },
    failedJobs: failed.map(
      ({ id, name, stage, failure_reason, allow_failure }) => ({
        id,
        name,
        stage,
        failure_reason,
        allow_failure,
      }),
    ),
    note: 'Lists up to 20 failed build jobs and the tail of up to three logs. Downstream pipeline jobs are not included.',
  };
  const report = [JSON.stringify(summary).slice(0, 4_000), ...traces].join(
    '\n\n',
  );
  return (
    connection.gitToken
      ? report.replaceAll(connection.gitToken, '[redacted]')
      : report
  ).slice(0, AI_PIPELINE_REPORT_LIMIT);
}
