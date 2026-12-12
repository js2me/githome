import { observer } from 'mobx-react-lite';
import { useId } from 'react';
import { t } from '@/shared/lib/i18n';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import type { LocalCopiesVM } from '../../model/vm';

export const ForgetCopyDialog = observer(
  ({ model }: { model: LocalCopiesVM }) => {
    const title = useId();
    const path = useId();
    return (
      <GlassDialog
        ref={model.forgetDialog}
        onClose={model.onForgetDialogClose}
        aria-labelledby={title}
        aria-describedby={path}
        className="w-[min(90vw,420px)] p-4"
      >
        <h3 id={title} className="font-semibold">
          {t('localCopies.confirmForget')}
        </h3>
        <p id={path} className="mt-2 break-all font-mono text-fg-muted text-xs">
          {model.copyToForget?.path}
        </p>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className="glass-control rounded-md px-3 py-1.5 text-xs"
            onClick={model.cancelForget}
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="glass-control rounded-md px-3 py-1.5 font-semibold text-xs"
            onClick={model.confirmForget}
          >
            {t('localCopies.forget')}
          </button>
        </div>
      </GlassDialog>
    );
  },
);
