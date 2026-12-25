import { createUniqueId, type JSX, Show } from 'solid-js';
import { isPipelineActive } from '@/entities/gitlab-pipelines/model/is-pipeline-active';
import {
  PipelineStatus,
  pipelineStatusLabel,
} from '@/entities/gitlab-pipelines/ui';
import type { GitLabPipelineSummaryDC } from '@/shared/api/gitlab/data-contracts';
import type { PipelineStageSummary } from '@/shared/api/gitlab/endpoints/pipelines/overview/get-pipeline-stage-summary';
import { t } from '@/shared/lib/i18n';
import { ChevronRight } from '@/shared/lib/solid/icons';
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
export const PipelineSummaryCard = (props: {
  card: PipelineRunItem;
  pipeline: Partial<GitLabPipelineSummaryDC>;
  stageSummary?: PipelineStageSummary | null;
  children?: JSX.Element;
}) => {
  const statusId = createUniqueId();
  return (
    <section
      class="mr-pipeline-card"
      data-tone={toneFor(props.card.status)}
      aria-label={props.card.name}
    >
      <div class="mr-pipeline-card-header">
        <span class="mr-pipeline-card-icon" aria-hidden="true">
          <PipelineStatus status={props.card.status} iconOnly />
        </span>
        <div class="min-w-0">
          <h3 class="flex flex-wrap items-center gap-x-1 font-semibold text-sm">
            <span class="min-w-0 [overflow-wrap:anywhere]">
              {props.card.name}
            </span>
            <span class="inline-flex min-w-0 items-center text-fg-muted">
              <span class="truncate font-mono text-xs">#{props.card.id}</span>
              {props.card.href && (
                <CopyButton
                  className="relative z-2 grid size-6 shrink-0 cursor-pointer place-items-center rounded-md transition-colors hover:bg-[var(--glass-hover)] hover:text-fg-default"
                  value={props.card.href}
                  iconOnly
                />
              )}
            </span>
          </h3>
          <div class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-fg-muted text-xs">
            <span class="mr-pipeline-card-status">
              {pipelineStatusLabel(props.card.status)}
            </span>
            {props.card.sha && (
              <CommitFilesLink
                className="rounded bg-[var(--glass-control)] px-1"
                sha={props.card.sha}
                href={props.card.commitFilesHref}
              />
            )}
            <Show when={props.pipeline.updated_at ?? props.pipeline.created_at}>
              {(date) => <Timestamp value={date()} />}
            </Show>
          </div>
        </div>
        <button
          type="button"
          class="mr-pipeline-card-details"
          aria-haspopup="dialog"
          data-pipeline-opener={props.card.key}
          aria-describedby={props.stageSummary ? statusId : undefined}
          aria-label={t('pipelines.openPipelineDetails', {
            v1: props.card.id,
            v2: pipelineStatusLabel(props.card.status),
          })}
          onClick={props.card.open}
        >
          {props.stageSummary ? (
            <PipelineStageChain
              summary={props.stageSummary}
              statusId={statusId}
              size="s"
            />
          ) : (
            <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
          )}
        </button>
      </div>
      {props.children}
    </section>
  );
};
