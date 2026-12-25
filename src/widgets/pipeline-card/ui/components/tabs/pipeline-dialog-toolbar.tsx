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
  const refreshing = () =>
    model.related.target ? model.related.refreshing : model.payload.refreshing;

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
      {model.related.target && (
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
          {!model.related.target && model.payload.kindLabel && (
            <span class="text-fg-muted text-xs">{model.payload.kindLabel}</span>
          )}
          {model.pipeline?.status && (
            <PipelineStatus status={model.pipeline.status} />
          )}
        </div>
      )}
      {(model.related.target
        ? model.pipeline?.ref
        : model.payload.description || model.pipeline?.ref) && (
        <div class="min-w-0 text-fg-muted text-xs [overflow-wrap:anywhere]">
          {!model.related.target && model.payload.description ? (
            model.payload.description
          ) : (
            <span class="font-mono">{model.pipeline?.ref}</span>
          )}
        </div>
      )}
      <div class="flex flex-wrap items-center gap-2 empty:hidden">
        {(!model.payload.manager || model.payload.projectId == null) && (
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
        {!model.related.target && model.payload.actions}
        {model.related.target && model.related.pipelineAction && (
          <button
            type="button"
            class="glass-control inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 font-semibold text-sm"
            disabled={model.related.blocked}
            onClick={() => void model.runRelatedPipelineAction()}
          >
            <Dynamic
              component={
                model.related.pipelineAction === 'cancel'
                  ? CircleStop
                  : ArrowRotateRight
              }
              className="size-4"
              aria-hidden="true"
            />
            {model.related.busy
              ? t('pipelines.working')
              : t(
                  model.related.pipelineAction === 'cancel'
                    ? 'common.cancel2'
                    : 'common.retry',
                )}
          </button>
        )}
        {model.pipeline?.web_url && (
          <button
            class="glass-control inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 font-semibold text-sm"
            type="button"
            aria-label={t('common.copyLink')}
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
