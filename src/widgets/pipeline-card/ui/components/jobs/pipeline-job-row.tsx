import type { JSX } from 'solid-js';
import {
  PipelineStatus,
  pipelineStatusLabel,
} from '@/entities/gitlab-pipelines/ui';
import type { GitLabJobDC } from '@/shared/api/gitlab/data-contracts';
import { t } from '@/shared/lib/i18n';

interface PipelineJobRowProps {
  job: GitLabJobDC;
  selected: boolean;
  actions?: JSX.Element;
  metadata?: JSX.Element;
  highlighted?: boolean;
  onOpen: (trigger: HTMLButtonElement) => void;
}
export const PipelineJobRow = (props: PipelineJobRowProps) => {
  return (
    <li
      class="pipeline-graph-job"
      data-pipeline-job-id={props.job.id}
      data-highlighted={props.highlighted || undefined}
    >
      <button
        type="button"
        aria-label={
          props.job.kind === 'trigger' || props.job.kind === 'external'
            ? props.job.name
            : t('pipelines.logForJob', {
                v1: props.job.name,
              })
        }
        aria-description={pipelineStatusLabel(props.job.status)}
        aria-haspopup="dialog"
        data-selected={props.selected || undefined}
        onClick={(event) => props.onOpen(event.currentTarget)}
        class="pipeline-graph-job-name"
        title={props.job.name}
      >
        <PipelineStatus status={props.job.status} iconOnly />
        <span class="flex min-w-0 flex-col items-start gap-0.5">
          <span class="pipeline-graph-job-label max-w-full truncate">
            {[...props.job.name.matchAll(/[^:/]*[:/]|[^:/]+/g)].map(
              (part, index, parts) => (
                <>
                  {part[0]}
                  {index < parts.length - 1 && <wbr />}
                </>
              ),
            )}
          </span>
          {props.job.kind === 'trigger' && (
            <span class="rounded-full bg-info-surface px-1.5 text-fg-link text-xs">
              {t('pipelines.trigger')}
            </span>
          )}
          {props.job.retried && (
            <span class="rounded-full bg-[var(--glass-hover)] px-1.5 text-fg-muted text-xs">
              {t('pipelines.retriedAttempt')}
            </span>
          )}
        </span>
      </button>
      {props.metadata}
      {props.actions}
    </li>
  );
};
