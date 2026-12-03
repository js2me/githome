import { TriangleExclamation } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { useId } from 'react';
import { t } from '@/shared/lib/i18n';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { actionClass } from '@/widgets/request-review/ui/components/header/action-classes';
import type { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
import { MrMergeBlockers } from './mr-merge-blockers';
import { MrMergeFields } from './mr-merge-fields';

const confirmClass =
  'glass-primary inline-flex min-h-8 items-center gap-1.5 rounded-md px-2.5 font-semibold text-xs';

export const MrMergeAction = observer(
  ({ model }: { model: MergeRequestDetailVM }) => {
    const merge = model.merge;
    const mr = model.parentViewModel.mrInfo.mergeRequestDetail;
    const titleId = useId();
    if (!mr) return null;

    const options = merge.options;
    const checks = merge.failedChecks;
    const blocked = checks.length > 0 && mr.state === 'opened';
    const warningId = `${titleId}-warning`;
    const cancelling = options?.autoMergeEnabled === true;
    const isTrain =
      merge.mode === 'MERGE_TRAIN' ||
      merge.mode === 'ADD_TO_MERGE_TRAIN_WHEN_CHECKS_PASS';
    const auto = merge.mode === 'MERGE_WHEN_CHECKS_PASS';
    const confirmLabel = cancelling
      ? 'review.cancelAutoMerge'
      : isTrain
        ? 'review.addToMergeTrain'
        : auto
          ? 'review.enableAutoMerge'
          : 'review.mergeAction';

    return (
      <>
        <button
          type="button"
          className={actionClass}
          aria-haspopup="dialog"
          aria-describedby={blocked ? warningId : undefined}
          title={
            blocked
              ? t('mergeChecks.blocked', { count: checks.length })
              : undefined
          }
          disabled={!merge.canOpen}
          onClick={merge.open}
        >
          {blocked && (
            <TriangleExclamation
              className="size-4 shrink-0 text-orange-500"
              aria-hidden
            />
          )}
          {t(
            merge.scheduled ? 'review.autoMergeEnabled' : 'review.mergeAction',
          )}
        </button>
        {blocked && (
          <span id={warningId} className="sr-only">
            {t('mergeChecks.blocked', { count: checks.length })}
          </span>
        )}
        <GlassDialog
          ref={merge.dialog}
          aria-labelledby={titleId}
          className="max-h-[85dvh] w-[min(34rem,calc(100%-2rem))] overflow-auto p-5 sm:p-6"
          onClose={merge.onClosed}
          onCancel={(event) => {
            if (merge.busy) event.preventDefault();
          }}
        >
          <p id={titleId} className="font-semibold text-lg">
            {t('review.mergeDialogTitle', { iid: mr.iid })}
          </p>
          <p className="mt-2 break-all text-fg-muted text-sm">
            {mr.source_branch} → {mr.target_branch}
          </p>
          <div className="mt-4 grid gap-3">
            {blocked && <MrMergeBlockers checks={checks} />}
            {merge.isLoading && (
              <StatusMessage>{t('review.checkingMerge')}</StatusMessage>
            )}
            {merge.error && (
              <div className="grid gap-2">
                <StatusMessage error>{merge.error}</StatusMessage>
                {!merge.busy && !merge.isLoading && (
                  <button
                    type="button"
                    className={actionClass}
                    onClick={merge.load}
                  >
                    {t('pipelines.refresh')}
                  </button>
                )}
              </div>
            )}
            {options && (
              <MrMergeFields
                model={merge}
                options={options}
                onShowCommits={model.showMergeCommits}
              />
            )}
          </div>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              className={actionClass}
              disabled={merge.busy}
              onClick={merge.close}
            >
              {t('common.cancel')}
            </button>
            {options && (cancelling || merge.mode) && (
              <button
                type="button"
                className={confirmClass}
                disabled={merge.busy}
                onClick={merge.confirm}
              >
                {t(merge.busy ? 'review.merging' : confirmLabel)}
              </button>
            )}
          </div>
        </GlassDialog>
      </>
    );
  },
);
