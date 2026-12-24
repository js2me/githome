import { mergeProps } from 'solid-js';
import {
  PipelineStatus,
  pipelineStatusLabel,
} from '@/entities/gitlab-pipelines/ui';
import type { GitLabPipelineSummaryDC } from '@/shared/api/gitlab/data-contracts';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
export const PipelineStatusButton = (_props: {
  pipeline: Pick<GitLabPipelineSummaryDC, 'id' | 'status'>;
  className?: string;
  plain?: boolean;
  onOpen: () => void;
}) => {
  const _values = mergeProps(
    {
      plain: false,
    },
    _props,
  );
  const label = derived(() =>
    t('pipelines.openPipelineDetails', {
      v1: _values.pipeline.id,
      v2: pipelineStatusLabel(_values.pipeline.status),
    }),
  );
  return (
    <button
      type="button"
      class={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-md py-0.5 text-xs',
        _values.plain
          ? 'cursor-pointer border-0 bg-transparent hover:underline'
          : 'glass-control px-2',
        _values.className,
      )}
      aria-haspopup="dialog"
      aria-label={label.value}
      title={label.value}
      onClick={_values.onOpen}
    >
      <span class="inline-flex" aria-hidden="true">
        <PipelineStatus status={_values.pipeline.status} iconOnly compact />
      </span>
      {t('pipelines.pipeline2')}
    </button>
  );
};
