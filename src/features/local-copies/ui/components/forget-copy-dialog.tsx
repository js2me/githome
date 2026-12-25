import { useViewModel } from 'mobx-view-model-solid';
import { createUniqueId } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { LocalCopiesVM } from '../../model/vm';
export const ForgetCopyDialog = () => {
  const model = useViewModel(LocalCopiesVM);

  const title = createUniqueId();
  const path = createUniqueId();
  return (
    <GlassDialog
      ref={model.forgetDialog}
      onClose={model.onForgetDialogClose}
      aria-labelledby={title}
      aria-describedby={path}
      className="w-[min(90vw,420px)] p-4"
    >
      <h3 id={title} class="font-semibold">
        {t('localCopies.confirmForget')}
      </h3>
      <p id={path} class="mt-2 break-all font-mono text-fg-muted text-xs">
        {model.copyToForget?.path}
      </p>
      <div class="mt-4 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          class="glass-control rounded-md px-3 py-1.5 text-xs"
          onClick={model.cancelForget}
        >
          {t('common.cancel')}
        </button>
        <button
          type="button"
          class="glass-control rounded-md px-3 py-1.5 font-semibold text-xs"
          onClick={model.confirmForget}
        >
          {t('localCopies.forget')}
        </button>
      </div>
    </GlassDialog>
  );
};
