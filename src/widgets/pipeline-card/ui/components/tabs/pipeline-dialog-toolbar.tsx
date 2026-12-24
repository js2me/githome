import { For } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { PipelineStatus } from '@/entities/gitlab-pipelines';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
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
  const isMrManager = derived(
    () => model.payload.manager && model.payload.projectId != null,
  );
  const isRelated = derived(() => Boolean(model.related.target));
  const refreshing = derived(() =>
    isRelated.value ? model.related.refreshing : model.payload.refreshing,
  );
  const getRelatedActionIcon = () =>
    model.related.pipelineAction === 'cancel' ? CircleStop : ArrowRotateRight;
  const relatedActionLabel = derived(() =>
    t(
      model.related.pipelineAction === 'cancel'
        ? 'common.cancel2'
        : 'common.retry',
    ),
  );
  const copyLabel = derived(() => t('common.copyLink'));
  const copyStatus = derived(() => model.clipboard.status);
  const copyFeedback = derived(() =>
    copyStatus.value === 'copied'
      ? t('review.copied')
      : copyStatus.value === 'failed'
        ? t('review.couldNotCopy')
        : '',
  );
  const getCopyIcon = () =>
    copyStatus.value === 'copied'
      ? Check
      : copyStatus.value === 'failed'
        ? Xmark
        : Copy;
  return (
    <>
      {isRelated.value && (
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
          {!isRelated.value && model.payload.kindLabel && (
            <span class="text-fg-muted text-xs">{model.payload.kindLabel}</span>
          )}
          {model.pipeline?.status && (
            <PipelineStatus status={model.pipeline.status} />
          )}
        </div>
      )}
      {(isRelated.value
        ? model.pipeline?.ref
        : model.payload.description || model.pipeline?.ref) && (
        <div class="min-w-0 text-fg-muted text-xs [overflow-wrap:anywhere]">
          {!isRelated.value && model.payload.description ? (
            model.payload.description
          ) : (
            <span class="font-mono">{model.pipeline?.ref}</span>
          )}
        </div>
      )}
      <div class="flex flex-wrap items-center gap-2 empty:hidden">
        {!isMrManager.value && (
          <button
            class="glass-control inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 font-semibold text-sm"
            type="button"
            aria-label={t('pipelines.refresh')}
            aria-busy={refreshing.value}
            disabled={refreshing.value}
            onClick={model.refresh}
          >
            <ArrowsRotateRight className="size-4" aria-hidden="true" />
            {t('pipelines.refresh')}
          </button>
        )}
        {!isRelated.value && model.payload.actions}
        {isRelated.value && model.related.pipelineAction && (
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
            {model.related.busy
              ? t('pipelines.working')
              : relatedActionLabel.value}
          </button>
        )}
        {model.pipeline?.web_url && (
          <button
            class="glass-control inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 font-semibold text-sm"
            type="button"
            aria-label={copyLabel.value}
            onClick={model.copyPipelineLink}
          >
            <Dynamic
              component={getCopyIcon()}
              className="size-4"
              aria-hidden="true"
            />
            {copyFeedback.value || t('review.link')}
            <span class="sr-only" role="status">
              {copyFeedback.value}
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
