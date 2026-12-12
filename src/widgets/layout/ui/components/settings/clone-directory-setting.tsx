import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { usesAndroidLocalGit } from '@/shared/lib/local-copies/platform';
import type { CloneDirectorySettings } from '../../../model/integrations/clone-directory-settings';

export const CloneDirectorySetting = observer(
  ({ model }: { model: CloneDirectorySettings }) => (
    <section className="glass-panel rounded-xl px-4 py-3">
      <h3 className="font-semibold text-sm">
        {t('localCopies.cloneDirectory')}
      </h3>
      <p className="mt-1 text-fg-muted text-sm">
        {t(
          usesAndroidLocalGit()
            ? 'localCopies.androidCloneDirectoryDescription'
            : 'localCopies.cloneDirectoryDescription',
        )}
      </p>
      <div className="mt-3 flex min-w-0 flex-wrap items-center justify-between gap-2">
        <span
          className="min-w-0 break-all font-mono text-fg-muted text-xs"
          title={model.directory ?? undefined}
        >
          {model.directory ?? t('localCopies.cloneDirectoryUnset')}
        </span>
        <button
          type="button"
          className="glass-control rounded-md px-2.5 py-1.5 text-xs"
          disabled={model.busy}
          onClick={model.choose}
        >
          {t('localCopies.chooseCloneDirectory')}
        </button>
      </div>
      {model.error && (
        <p role="alert" className="mt-2 text-[var(--color-danger-fg)] text-xs">
          {model.error}
        </p>
      )}
    </section>
  ),
);
