import { createUniqueId } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { actionClass } from '@/widgets/request-review/ui/components/header/action-classes';
import type { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
import { MrMergeAction } from './merge-action/mr-merge-action';
export const MrLifecycleActions = ({
  model,
}: {
  model: MergeRequestDetailVM;
}) => {
  const info = derived(() => model.parentViewModel.mrInfo);
  const titleId = createUniqueId();
  const descriptionId = createUniqueId();
  const mr = derived(() => info.value.mergeRequestDetail);
  return (
    <>
      {(() => {
        if (mr.value?.state !== 'opened' && mr.value?.state !== 'locked')
          return null;
        const action = info.value.actionInProgress;
        const busy = () => action !== null || model.merge.isMerging;
        const draft = mr.value.draft || mr.value.work_in_progress;
        return (
          <>
            <MrMergeAction model={model} />
            {mr.value.state === 'opened' && model.metadata.canUpdate && (
              <label
                class={cn(
                  actionClass,
                  busy() ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
                )}
              >
                <input
                  type="checkbox"
                  class="size-3.5 accent-accent-blue"
                  checked={Boolean(draft)}
                  disabled={busy()}
                  onChange={info.value.toggleDraft}
                />
                {t('review.draft')}
              </label>
            )}
            <GlassDialog
              ref={model.closeMrDialog}
              aria-labelledby={titleId}
              aria-describedby={descriptionId}
              className="w-[min(28rem,calc(100%-2rem))] p-5 sm:p-6"
            >
              <p id={titleId} class="font-semibold text-lg">
                {t('review.confirmCloseTitle', {
                  v1: mr.value.iid,
                })}
              </p>
              <p id={descriptionId} class="mt-2 text-fg-muted text-sm">
                {t('review.confirmCloseDescription')}
              </p>
              <div class="mt-5 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  class={actionClass}
                  onClick={model.dismissCloseMrDialog}
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  class={cn(actionClass, 'text-[var(--color-danger-fg)]')}
                  disabled={busy()}
                  onClick={model.confirmCloseMr}
                >
                  {t('review.confirmCloseAction')}
                </button>
              </div>
            </GlassDialog>
          </>
        );
      })()}
    </>
  );
};
