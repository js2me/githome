import { createMemo } from 'solid-js';
import {
  PipelineStatus,
  pipelineStatusLabel,
} from '@/entities/gitlab-pipelines/ui';
import type { GitLabPipelineSummaryDC } from '@/shared/api/gitlab/data-contracts';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';

export const PipelineStatusButton = (props: {
  pipeline: Pick<GitLabPipelineSummaryDC, 'id' | 'status'>;
  className?: string;
  plain?: boolean;
  onOpen: () => void;
}) => {
  const label = createMemo(() =>
    t('pipelines.openPipelineDetails', {
      v1: props.pipeline.id,
      v2: pipelineStatusLabel(props.pipeline.status),
    }),
  );
  return (
    <button
      type="button"
      class={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-md py-0.5 text-xs',
        props.plain
          ? 'cursor-pointer border-0 bg-transparent hover:underline'
          : 'glass-control px-2',
        props.className,
      )}
      aria-haspopup="dialog"
      aria-label={label()}
      title={label()}
      onClick={props.onOpen}
    >
      <span class="inline-flex" aria-hidden="true">
        <PipelineStatus status={props.pipeline.status} iconOnly compact />
      </span>
      {t('pipelines.pipeline2')}
    </button>
  );
};
