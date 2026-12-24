import { createMemo, For } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { PipelineStatus } from '@/entities/gitlab-pipelines';
import { t } from '@/shared/lib/i18n';
import {
  ArrowRotateRight,
  ArrowsRotateRight,
  Check,
  ChevronLeft,
  CircleStop,
  Copy,
  Xmark,
} from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import type { PipelineDetailsDialogVM } from '../../../model/details-dialog';
export const PipelineDialogToolbar = ({
  model,
}: {
  model: PipelineDetailsDialogVM;
}) => {
  const isMrManager = () =>
    model.payload.manager && model.payload.projectId != null;
  const isRelated = () => Boolean(model.related.target);
  const refreshing = () =>
    isRelated() ? model.related.refreshing : model.payload.refreshing;
  const getRelatedActionIcon = () =>
    model.related.pipelineAction === 'cancel' ? CircleStop : ArrowRotateRight;
  const relatedActionLabel = () =>
    t(
      model.related.pipelineAction === 'cancel'
        ? 'common.cancel2'
        : 'common.retry',
    );
  const copyLabel = () => t('common.copyLink');

  const copyFeedback = createMemo(() =>
    model.clipboard.status === 'copied'
      ? t('review.copied')
      : model.clipboard.status === 'failed'
        ? t('review.couldNotCopy')
        : '',
  );
  const getCopyIcon = () =>
    model.clipboard.status === 'copied'
      ? Check
      : model.clipboard.status === 'failed'
        ? Xmark
        : Copy;
  return (
    <>
      {isRelated() && (
        <button
          type="button"
          class="glass-control inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-sm"
          onClick={model.related.back}
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          {t('pipelines.backToPipeline')}
        </button>
      )}
      {model.payload.manager && (
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 class="font-semibold">
            {t('pipelines.pipelineNumber', {
              id: model.pipelineId,
            })}
          </h3>
          {!isRelated() && model.payload.kindLabel && (
            <span class="text-fg-muted text-xs">{model.payload.kindLabel}</span>
          )}
          {model.pipeline?.status && (
            <PipelineStatus status={model.pipeline.status} />
          )}
        </div>
      )}
      {(isRelated()
        ? model.pipeline?.ref
        : model.payload.description || model.pipeline?.ref) && (
        <div class="min-w-0 text-fg-muted text-xs [overflow-wrap:anywhere]">
          {!isRelated() && model.payload.description ? (
            model.payload.description
          ) : (
            <span class="font-mono">{model.pipeline?.ref}</span>
          )}
        </div>
      )}
      <div class="flex flex-wrap items-center gap-2 empty:hidden">
        {!isMrManager() && (
          <button
            class="glass-control inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 font-semibold text-sm"
            type="button"
            aria-label={t('pipelines.refresh')}
            aria-busy={refreshing()}
            disabled={refreshing()}
            onClick={model.refresh}
          >
            <ArrowsRotateRight className="size-4" aria-hidden="true" />
            {t('pipelines.refresh')}
          </button>
        )}
        {!isRelated() && model.payload.actions}
        {isRelated() && model.related.pipelineAction && (
          <button
            type="button"
            class="glass-control inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 font-semibold text-sm"
            disabled={model.related.blocked}
            onClick={() => void model.runRelatedPipelineAction()}
          >
            <Dynamic
              component={getRelatedActionIcon()}
              className="size-4"
              aria-hidden="true"
            />
            {model.related.busy ? t('pipelines.working') : relatedActionLabel()}
          </button>
        )}
        {model.pipeline?.web_url && (
          <button
            class="glass-control inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 font-semibold text-sm"
            type="button"
            aria-label={copyLabel()}
            onClick={model.copyPipelineLink}
          >
            <Dynamic
              component={getCopyIcon()}
              className="size-4"
              aria-hidden="true"
            />
            {copyFeedback() || t('review.link')}
            <span class="sr-only" role="status">
              {copyFeedback()}
            </span>
          </button>
        )}
        {model.jobFixPrompt && (
          <For each={[model.runKey]}>
            {() => (
              <CopyButton
                className="glass-control inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 font-semibold text-sm"
                value={model.jobFixPrompt!}
                label={t('pipelines.fixPromptLabel')}
                ariaLabel={t('pipelines.copyJobFixPrompt')}
                icon={<span aria-hidden="true">🤖</span>}
              />
            )}
          </For>
        )}
      </div>
    </>
  );
};
