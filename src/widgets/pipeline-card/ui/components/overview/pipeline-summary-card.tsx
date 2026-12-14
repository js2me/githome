import { ChevronRight } from '@gravity-ui/icons';
import { type ReactNode, useId } from 'react';
import { isPipelineActive } from '@/entities/gitlab-pipelines/model/is-pipeline-active';
import {
  PipelineStatus,
  pipelineStatusLabel,
} from '@/entities/gitlab-pipelines/ui';
import type { GitLabPipelineSummaryDC } from '@/shared/api/gitlab/data-contracts';
import type { PipelineStageSummary } from '@/shared/api/gitlab/endpoints/pipelines/overview/get-pipeline-stage-summary';
import { t } from '@/shared/lib/i18n';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { PipelineStageChain } from '@/widgets/pipeline-stage-chain/ui';
import { Timestamp } from '@/widgets/request-review/ui/components/header/timestamp';
import type { PipelineRunItem } from '../../../model/commits/history-run';
import './pipeline-summary-card.css';

const toneFor = (status: string) => {
  if (status === 'success') return 'success';
  if (status === 'failed') return 'failed';
  if (status === 'manual' || status === 'blocked') return 'manual';
  if (isPipelineActive(status)) return 'active';
};

export const PipelineSummaryCard = ({
  card,
  pipeline,
  stageSummary,
  children,
}: {
  card: PipelineRunItem;
  pipeline: Partial<GitLabPipelineSummaryDC>;
  stageSummary?: PipelineStageSummary | null;
  children?: ReactNode;
}) => {
  const timestamp = pipeline.updated_at ?? pipeline.created_at;
  const statusId = useId();
  return (
    <section
      className="mr-pipeline-card"
      data-tone={toneFor(card.status)}
      aria-label={card.name}
    >
      <div className="mr-pipeline-card-header">
        <span className="mr-pipeline-card-icon" aria-hidden>
          <PipelineStatus status={card.status} iconOnly />
        </span>
        <div className="min-w-0">
          <h3 className="flex flex-wrap items-center gap-x-1 font-semibold text-sm">
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {card.name}
            </span>
            <span className="inline-flex min-w-0 items-center text-fg-muted">
              <span className="truncate font-mono text-xs">#{card.id}</span>
              {card.href && (
                <CopyButton
                  className="relative z-2 grid size-6 shrink-0 cursor-pointer place-items-center rounded-md transition-colors hover:bg-[var(--glass-hover)] hover:text-fg-default"
                  value={card.href}
                  iconOnly
                />
              )}
            </span>
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-fg-muted text-xs">
            <span className="mr-pipeline-card-status">
              {pipelineStatusLabel(card.status)}
            </span>
            {card.sha && (
              <CommitFilesLink
                className="rounded bg-[var(--glass-control)] px-1"
                sha={card.sha}
                href={card.commitFilesHref}
              />
            )}
            {timestamp && <Timestamp value={timestamp} />}
          </div>
        </div>
        <button
          type="button"
          className="mr-pipeline-card-details"
          aria-haspopup="dialog"
          aria-describedby={stageSummary ? statusId : undefined}
          aria-label={t('pipelines.openPipelineDetails', {
            v1: card.id,
            v2: pipelineStatusLabel(card.status),
          })}
          onClick={card.open}
        >
          {stageSummary ? (
            <PipelineStageChain
              summary={stageSummary}
              statusId={statusId}
              size="s"
            />
          ) : (
            <ChevronRight className="size-3.5 shrink-0" aria-hidden />
          )}
        </button>
      </div>
      {children}
    </section>
  );
};
