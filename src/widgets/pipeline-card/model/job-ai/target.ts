import type { GitLabJobDC } from '@/shared/api/gitlab/data-contracts';
import { createAiRepositoryWorkspace } from '@/shared/lib/ai/review-context';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { AiThreadTarget } from '@/shared/ui/git-diff/ai/model/context';

const LOG_LIMIT = 12_000;

export interface JobAiInput {
  job: GitLabJobDC;
  attemptIds?: readonly number[];
  projectPath?: string;
  pipelineId: number;
  pipeline?: { sha?: string; ref?: string };
}

export function createJobAiTarget(
  connection: GitLabConnection,
  { job, projectPath, pipelineId, pipeline }: JobAiInput,
  log: string,
): AiThreadTarget | undefined {
  if (!projectPath || !pipeline?.sha) return undefined;
  const workspace = createAiRepositoryWorkspace(
    connection,
    projectPath,
    pipeline.sha,
  );
  if (!workspace) return undefined;
  const { id, name, stage, status, failure_reason, web_url } = job;
  const redacted = connection.gitToken
    ? log.replaceAll(connection.gitToken, '[redacted]')
    : log;
  return {
    scope: 'pipelineJob',
    context: {
      workspace,
      reviewUrl: web_url ?? '',
      title: name,
      description: JSON.stringify({
        jobId: id,
        pipelineId,
        stage,
        status,
        ref: pipeline.ref,
        failureReason: failure_reason,
      }),
    },
    snapshot: {
      revision: workspace.revision,
      repositoryUrl: workspace.repositoryUrl,
      oldPath: '',
      newPath: '',
      diff: '',
    },
    jobLog: {
      text: redacted.slice(-LOG_LIMIT),
      truncated: redacted.length > LOG_LIMIT,
    },
  };
}
