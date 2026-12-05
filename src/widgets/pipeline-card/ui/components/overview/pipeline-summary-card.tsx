import { ArrowUpRightFromSquare, ChevronRight } from '@gravity-ui/icons';
import type { ReactNode } from 'react';
import { isPipelineActive } from '@/entities/gitlab-pipelines/model/is-pipeline-active';
import {
  PipelineStatus,
  pipelineStatusLabel,
} from '@/entities/gitlab-pipelines/ui';
import type { GitLabPipelineSummaryDC } from '@/shared/api/gitlab/data-contracts';
import type { PipelineStageStatus } from '@/shared/api/gitlab/endpoints/pipelines/overview/get-pipeline-stage-statuses';
import { t } from '@/shared/lib/i18n';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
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
  stages,
  children,
}: {
  card: PipelineRunItem;
  pipeline: Partial<GitLabPipelineSummaryDC>;
  stages: readonly PipelineStageStatus[];
  children?: ReactNode;
}) => {
  const timestamp = pipeline.updated_at ?? pipeline.created_at;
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
          <h3 className="flex flex-wrap items-baseline gap-x-1.5 font-semibold text-sm">
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {card.name}
            </span>
            {card.href ? (
              <a
                className="inline-flex items-center gap-1 rounded-sm font-mono text-fg-link text-xs hover:underline"
                href={card.href}
                target="_blank"
                rel="noreferrer"
                aria-label={t('pipelines.openPipelineInGitlab', {
                  v1: card.id,
                })}
              >
                #{card.id}
                <ArrowUpRightFromSquare className="size-3" aria-hidden />
              </a>
            ) : (
              <span className="font-mono text-fg-muted text-xs">
                #{card.id}
              </span>
            )}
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
          className="glass-control mr-pipeline-card-details"
          aria-haspopup="dialog"
          aria-label={t('pipelines.openPipelineDetails', {
            v1: card.id,
            v2: pipelineStatusLabel(card.status),
          })}
          onClick={card.open}
        >
          {stages.length > 0 && (
            <span className="mr-pipeline-mini-graph" aria-hidden>
              {stages.slice(0, 3).map(({ name, status }) => (
                <span
                  key={name}
                  className="mr-pipeline-mini-stage"
                  title={`${name} · ${pipelineStatusLabel(status)}`}
                >
                  <PipelineStatus status={status} iconOnly />
                </span>
              ))}
              {stages.length > 3 && (
                <span className="ms-1 text-fg-muted text-xs">
                  +{stages.length - 3}
                </span>
              )}
            </span>
          )}
          <ChevronRight className="size-3.5 shrink-0" aria-hidden />
        </button>
      </div>
      {children}
    </section>
  );
};
