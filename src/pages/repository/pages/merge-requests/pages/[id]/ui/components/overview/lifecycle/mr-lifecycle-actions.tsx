import { Xmark } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { useId } from 'react';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { actionClass } from '@/widgets/request-review/ui/components/header/action-classes';
import type { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
import { MrMergeAction } from './merge-action/mr-merge-action';

export const MrLifecycleActions = observer(
  ({ model }: { model: MergeRequestDetailVM }) => {
    const info = model.parentViewModel.mrInfo;
    const titleId = useId();
    const descriptionId = useId();
    const mr = info.mergeRequestDetail;
    if (mr?.state !== 'opened' && mr?.state !== 'locked') return null;

    const action = info.actionInProgress;
    const busy = action !== null || model.merge.isMerging;

    const draft = mr.draft || mr.work_in_progress;

    return (
      <>
        <MrMergeAction model={model} />
        {mr.state === 'opened' && model.metadata.canUpdate && (
          <label
            className={cn(
              actionClass,
              busy ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
            )}
          >
            <input
              type="checkbox"
              className="size-3.5 accent-accent-blue"
              checked={Boolean(draft)}
              disabled={busy}
              onChange={info.toggleDraft}
            />
            {t('review.draft')}
          </label>
        )}
        <button
          type="button"
          className={actionClass}
          aria-haspopup="dialog"
          disabled={busy}
          onClick={model.showCloseMrDialog}
        >
          <Xmark aria-hidden className="size-3.5" />
          {t(action === 'close' ? 'review.closing' : 'common.close')}
        </button>
        <GlassDialog
          ref={model.closeMrDialog}
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          className="w-[min(28rem,calc(100%-2rem))] p-5 sm:p-6"
        >
          <p id={titleId} className="font-semibold text-lg">
            {t('review.confirmCloseTitle', { v1: mr.iid })}
          </p>
          <p id={descriptionId} className="mt-2 text-fg-muted text-sm">
            {t('review.confirmCloseDescription')}
          </p>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              className={actionClass}
              onClick={model.dismissCloseMrDialog}
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className={cn(actionClass, 'text-[var(--color-danger-fg)]')}
              disabled={busy}
              onClick={model.confirmCloseMr}
            >
              {t('review.confirmCloseAction')}
            </button>
          </div>
        </GlassDialog>
      </>
    );
  },
);
