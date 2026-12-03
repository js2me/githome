import { observer } from 'mobx-react-lite';
import { Fragment, type ReactNode } from 'react';
import {
  PipelineStatus,
  pipelineStatusLabel,
} from '@/entities/gitlab-pipelines/ui';
import type { GitLabJobDC } from '@/shared/api/gitlab/data-contracts';
import { t } from '@/shared/lib/i18n';

interface PipelineJobRowProps {
  job: GitLabJobDC;
  selected: boolean;
  actions?: ReactNode;
  metadata?: ReactNode;
  highlighted?: boolean;
  onOpen: (trigger: HTMLButtonElement) => void;
}

export const PipelineJobRow = observer(
  ({
    job,
    selected,
    actions,
    metadata,
    highlighted,
    onOpen,
  }: PipelineJobRowProps) => (
    <li
      className="pipeline-graph-job"
      data-pipeline-job-id={job.id}
      data-highlighted={highlighted || undefined}
    >
      <button
        type="button"
        aria-label={
          job.kind === 'trigger' || job.kind === 'external'
            ? job.name
            : t('pipelines.logForJob', { v1: job.name })
        }
        aria-description={pipelineStatusLabel(job.status)}
        aria-haspopup="dialog"
        data-selected={selected || undefined}
        onClick={(event) => onOpen(event.currentTarget)}
        className="pipeline-graph-job-name"
        title={job.name}
      >
        <PipelineStatus status={job.status} iconOnly />
        <span className="flex min-w-0 flex-col items-start gap-0.5">
          <span className="pipeline-graph-job-label max-w-full truncate">
            {[...job.name.matchAll(/[^:/]*[:/]|[^:/]+/g)].map(
              (part, index, parts) => (
                <Fragment key={part.index}>
                  {part[0]}
                  {index < parts.length - 1 && <wbr />}
                </Fragment>
              ),
            )}
          </span>
          {job.kind === 'trigger' && (
            <span className="rounded-full bg-info-surface px-1.5 text-fg-link text-xs">
              {t('pipelines.trigger')}
            </span>
          )}
          {job.retried && (
            <span className="rounded-full bg-[var(--glass-hover)] px-1.5 text-fg-muted text-xs">
              {t('pipelines.retriedAttempt')}
            </span>
          )}
        </span>
      </button>
      {metadata}
      {actions}
    </li>
  ),
);
