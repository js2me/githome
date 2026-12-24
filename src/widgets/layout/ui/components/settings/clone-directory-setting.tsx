import { t } from '@/shared/lib/i18n';
import { usesAndroidLocalGit } from '@/shared/lib/local-copies/platform';
import type { CloneDirectorySettings } from '../../../model/integrations/clone-directory-settings';
export const CloneDirectorySetting = ({
  model,
}: {
  model: CloneDirectorySettings;
}) => {
  return (
    <section class="glass-panel rounded-xl px-4 py-3">
      <h3 class="font-semibold text-sm">{t('localCopies.cloneDirectory')}</h3>
      <p class="mt-1 text-fg-muted text-sm">
        {t(
          usesAndroidLocalGit()
            ? 'localCopies.androidCloneDirectoryDescription'
            : 'localCopies.cloneDirectoryDescription',
        )}
      </p>
      <div class="mt-3 flex min-w-0 flex-wrap items-center justify-between gap-2">
        <span
          class="min-w-0 break-all font-mono text-fg-muted text-xs"
          title={model.directory ?? undefined}
        >
          {model.directory ?? t('localCopies.cloneDirectoryUnset')}
        </span>
        <button
          type="button"
          class="glass-control rounded-md px-2.5 py-1.5 text-xs"
          disabled={model.busy}
          onClick={model.choose}
        >
          {t('localCopies.chooseCloneDirectory')}
        </button>
      </div>
      {model.error && (
        <p role="alert" class="mt-2 text-[var(--color-danger-fg)] text-xs">
          {model.error}
        </p>
      )}
    </section>
  );
};
