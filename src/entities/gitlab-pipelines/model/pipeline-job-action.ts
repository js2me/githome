import type { GitLabJobActionDC, GitLabJobDC } from '@/shared/api/gitlab';
import { isPipelineActive } from './is-pipeline-active';

export type PipelineJobAction = GitLabJobActionDC;

export const pipelineJobAction = (
  { status, action, kind }: Pick<GitLabJobDC, 'status' | 'action' | 'kind'>,
  allowStatusFallback = true,
): PipelineJobAction | null => {
  if (action !== undefined) return action;
  if (!allowStatusFallback) return null;
  if (status === 'manual') return 'play';
  if (status === 'scheduled' && kind !== 'trigger') return 'unschedule';
  if (status === 'failed' || status === 'canceled' || status === 'success')
    return 'retry';
  if (kind !== 'trigger' && isPipelineActive(status) && status !== 'canceling')
    return 'cancel';
  return null;
};
