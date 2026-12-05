import {
  PipelineStatus,
  pipelineStatusLabel,
} from '@/entities/gitlab-pipelines/ui';
import type { GitLabPipelineSummaryDC } from '@/shared/api/gitlab/data-contracts';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';

export const PipelineStatusButton = ({
  pipeline,
  className,
  plain = false,
  onOpen,
}: {
  pipeline: Pick<GitLabPipelineSummaryDC, 'id' | 'status'>;
  className?: string;
  plain?: boolean;
  onOpen: () => void;
}) => {
  const label = t('pipelines.openPipelineDetails', {
    v1: pipeline.id,
    v2: pipelineStatusLabel(pipeline.status),
  });
  return (
    <button
      type="button"
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-md py-0.5 text-xs',
        plain
          ? 'cursor-pointer border-0 bg-transparent hover:underline'
          : 'glass-control px-2',
        className,
      )}
      aria-haspopup="dialog"
      aria-label={label}
      title={label}
      onClick={onOpen}
    >
      <span className="inline-flex" aria-hidden>
        <PipelineStatus status={pipeline.status} iconOnly compact />
      </span>
      {t('pipelines.pipeline2')}
    </button>
  );
};
