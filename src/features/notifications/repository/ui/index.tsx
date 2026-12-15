import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { RepositoryNotificationsVM } from '../model/vm';
import { CiRules } from './components/ci-rules';
import { MergeOptions } from './components/merge-options';

export const RepositoryNotifications = withPropsViewModel(
  RepositoryNotificationsVM,
  ({ model }) => {
    const store = model.globals.stores.notifications;
    return (
      <section
        className="grid min-w-0 gap-4 text-sm"
        aria-label={t('notifications.title')}
      >
        {!store.platform || store.state?.permission === 'unsupported' ? (
          <p className="text-fg-muted">{t('notifications.unsupported')}</p>
        ) : (
          (!store.enabled || !store.allowed) && (
            <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3">
              <p className="min-w-48 flex-1 text-fg-muted">
                {t(
                  store.state?.permission === 'denied'
                    ? 'notifications.denied'
                    : 'notifications.paused',
                )}
              </p>
              <button
                type="button"
                className="glass-primary min-h-9 rounded-lg px-3 font-medium"
                disabled={store.busy}
                onClick={model.enable}
              >
                {t(
                  store.state?.permission === 'denied'
                    ? 'notifications.openSettings'
                    : 'notifications.enable',
                )}
              </button>
            </div>
          )
        )}
        {(store.error || store.syncError) && (
          <p role="alert" className="text-[var(--color-danger-fg)]">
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
