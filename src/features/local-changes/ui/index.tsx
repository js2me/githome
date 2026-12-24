import { t } from '@/shared/lib/i18n';
import type { LocalChanges } from '../model/vm';
export const LocalChangesToggle = ({ model }: { model: LocalChanges }) => {
  return (
    <>
      {(() => {
        if (!model.selectedCopy) return null;
        return (
          <button
            type="button"
            class="glass-control shrink-0 rounded-md px-2.5 py-1.5 font-semibold text-xs aria-pressed:border-accent-blue aria-pressed:text-fg-link"
            aria-label={t('localCopies.changes')}
            aria-pressed={model.active}
            title={model.selectedCopy.checkout.entry.path}
            onClick={model.toggle}
          >
            {t('localCopies.changes')}
          </button>
        );
      })()}
    </>
  );
};
