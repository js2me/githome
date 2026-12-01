import {
  ArrowRotateRight,
  ArrowsRotateRight,
  ArrowUpRightFromSquare,
  Check,
  ChevronLeft,
  CircleStop,
  Copy,
  Xmark,
} from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { PipelineStatus } from '@/entities/gitlab-pipelines';
import { t } from '@/shared/lib/i18n';
import type { PipelineDetailsDialogVM } from '../../model/details-dialog';

export const PipelineDialogToolbar = observer(({ model }: { model: PipelineDetailsDialogVM }) => {
  const { kindLabel, manager, description, actions } = model.payload;
  const { related, pipeline, pipelineId } = model;
  const isRelated = Boolean(related.target);
  const gitlab = model.payload.projectId != null;
  const refreshing = isRelated ? related.refreshing : model.payload.refreshing;
  const RelatedActionIcon = related.pipelineAction === 'cancel' ? CircleStop : ArrowRotateRight;
  const relatedActionLabel = t(related.pipelineAction === 'cancel' ? 'common.cancel2' : 'common.retry');
  const copyLabel = t('pipelines.copyLink');
  const copyStatus = model.clipboard.status;
  const copyFeedback = copyStatus === 'copied' ? t('review.copied') :
    copyStatus === 'failed' ? t('review.couldNotCopy') : '';
  const CopyIcon = copyStatus === 'copied' ? Check : copyStatus === 'failed' ? Xmark : Copy;
  return (
    <>
            {isRelated && (
              <button
                type="button"
                className="glass-control inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-sm"
                onClick={related.back}
              >
                <ChevronLeft className="size-4" aria-hidden />
                {t('pipelines.backToPipeline')}
              </button>
            )}
            {manager && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h3 className="font-semibold">
                  {t('pipelines.pipelineNumber', { id: pipelineId })}
                </h3>
                {!isRelated && kindLabel && (
                  <span className="text-fg-muted text-xs">{kindLabel}</span>
                )}
                {pipeline?.status && (
                  <PipelineStatus status={pipeline.status} />
                )}
              </div>
            )}
            {(isRelated ? pipeline?.ref : description || pipeline?.ref) && (
              <div className="min-w-0 text-fg-muted text-xs [overflow-wrap:anywhere]">
                {!isRelated && description ? (
                  description
                ) : (
                  <span className="font-mono">{pipeline?.ref}</span>
                )}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button
                className="glass-control inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 font-semibold text-sm"
                type="button"
                aria-label={t('pipelines.refresh')}
                aria-busy={refreshing}
                disabled={refreshing}
                onClick={model.refresh}
              >
                <ArrowsRotateRight className="size-4" aria-hidden />
                {t('pipelines.refresh')}
              </button>
              {!isRelated && actions}
              {isRelated && related.pipelineAction && (
                <button
                  type="button"
                  className="glass-control inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 font-semibold text-sm"
                  disabled={related.blocked}
                  onClick={() => void model.runRelatedPipelineAction()}
                >
                  <RelatedActionIcon className="size-4" aria-hidden />
                  {related.busy ? t('pipelines.working') : relatedActionLabel}
                </button>
              )}
              {manager && pipeline?.web_url && (
                <button
                  className="glass-control inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 font-semibold text-sm"
                  type="button"
                  aria-label={copyLabel}
                  onClick={model.copyPipelineLink}
                >
                  <CopyIcon className="size-4" aria-hidden />
                  {copyFeedback || copyLabel}
                  <span className="sr-only" role="status">
                    {copyFeedback}
                  </span>
                </button>
              )}
              {(!manager || gitlab) && pipeline?.web_url && (
                <a
                  className="inline-flex items-center gap-1 rounded-sm text-fg-link text-xs hover:underline"
                  href={pipeline.web_url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t('common.openInGitLab')}{' '}
                  <ArrowUpRightFromSquare className="size-3" aria-hidden />
                </a>
              )}
            </div>
    </>
  );
});
