import { withPropsViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { RepositoryNotificationsVM } from '../model/vm';
import { CiRules } from './components/ci-rules';
import { MergeOptions } from './components/merge-options';
export const RepositoryNotifications = withPropsViewModel(
  RepositoryNotificationsVM,
  ({ model }) => {
    const store = derived(() => model.globals.stores.notifications);
    return (
      <section
        class="grid min-w-0 gap-4 text-sm"
        aria-label={t('notifications.title')}
      >
        {!store.value.platform ||
        store.value.state?.permission === 'unsupported' ? (
          <p class="text-fg-muted">{t('notifications.unsupported')}</p>
        ) : (
          (!store.value.enabled || !store.value.allowed) && (
            <div class="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3">
              <p class="min-w-48 flex-1 text-fg-muted">
                {t(
                  store.value.state?.permission === 'denied'
                    ? 'notifications.denied'
                    : 'notifications.paused',
                )}
              </p>
              <button
                type="button"
                class="glass-primary min-h-9 rounded-lg px-3 font-medium"
                disabled={store.value.busy}
                onClick={model.enable}
              >
                {t(
                  store.value.state?.permission === 'denied'
                    ? 'notifications.openSettings'
                    : 'notifications.enable',
                )}
              </button>
            </div>
          )
        )}
        {(store.value.error || store.value.syncError) && (
          <p role="alert" class="text-[var(--color-danger-fg)]">
            {t('notifications.error')}
          </p>
        )}
        {model.subscription ? (
          <>
            <MergeOptions model={model} />
            <CiRules model={model} />
          </>
        ) : (
          <p role="status">{t('common.loading')}</p>
        )}
      </section>
    );
  },
);
