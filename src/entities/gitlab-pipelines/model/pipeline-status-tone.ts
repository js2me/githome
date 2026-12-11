import { isPipelineActive } from './is-pipeline-active';

export const pipelineStatusColors = {
  success: 'var(--color-success-fg)',
  running: 'var(--color-accent-blue)',
  waiting: 'var(--color-pipeline-waiting)',
  manual: 'var(--color-pipeline-manual)',
  blocked: 'var(--color-pipeline-blocked)',
  failed: 'var(--color-danger-fg)',
  neutral: 'var(--color-fg-muted)',
} as const;

export type PipelineStatusTone = keyof typeof pipelineStatusColors;

export const pipelineStatusTone = (status: string): PipelineStatusTone => {
  switch (status) {
    case 'success':
    case 'running':
    case 'manual':
    case 'blocked':
    case 'failed':
      return status;
    case 'canceling':
      return 'neutral';
    default:
      return isPipelineActive(status) ? 'waiting' : 'neutral';
  }
};
