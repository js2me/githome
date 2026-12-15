import { ChevronRight } from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { NotificationSettingsVM } from '../model/vm';

const button =
  'glass-control min-h-9 rounded-lg px-3 font-medium disabled:opacity-50';
export const NotificationSettings = withPropsViewModel(
  NotificationSettingsVM,
  ({ model }) => {
    const store = model.globals.stores.notifications;
    const state = store.state;
    const { permission, readError } = model;
    return (
      <section
        aria-labelledby="settings-notifications"
        className="space-y-4 text-sm"
      >
        <h3 id="settings-notifications" className="font-semibold text-lg">
          {t('notifications.title')}
        </h3>
        <div className="glass-panel divide-y divide-border-default rounded-xl">
          <label className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3">
            <span>
              <span className="block font-semibold">
                {t('notifications.enable')}
              </span>
              <span className="mt-1 block text-fg-muted">
                {t('notifications.device')}
              </span>
            </span>
            <input
              type="checkbox"
              className="size-4 shrink-0 accent-brand"
              checked={store.enabled}
              disabled={
                !store.enabled && (store.busy || permission === 'unsupported')
              }
              onChange={(e) => void store.setEnabled(e.currentTarget.checked)}
            />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <p className="min-w-40 flex-1 text-fg-muted" role="status">
              {permission
                ? t(`notifications.${permission}`)
                : t('common.loading')}
            </p>
            {permission === 'denied' ? (
              <button
                type="button"
                className={button}
                onClick={() => void store.settingsPage()}
              >
                {t('notifications.openSettings')}
              </button>
            ) : (
              permission !== 'unsupported' && (
                <button
                  type="button"
                  className={button}
                  disabled={!store.enabled || !store.allowed || store.busy}
                  onClick={() => void store.test()}
                >
                  {t('notifications.test')}
                </button>
              )
            )}
          </div>
          {state?.fastBlocked ? (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <p className="min-w-40 flex-1 text-fg-muted">
                {t('notifications.fastBlocked')}
              </p>
              <button
                type="button"
                className={button}
                onClick={() => void store.settingsPage()}
              >
                {t('notifications.openSettings')}
              </button>
            </div>
          ) : (
            store.platform?.kind === 'android' && (
              <label className="flex items-center justify-between gap-3 px-4 py-3">
                <span>
                  <span className="block font-semibold">
                    {t('notifications.fast')}
                  </span>
                  <span className="mt-1 block text-fg-muted">
                    {t('notifications.fastHelp')}
                  </span>
                </span>
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-brand"
                  checked={!!state?.fast && store.enabled}
                  disabled={
                    store.busy || store.syncing || !store.watches.length
                  }
                  onChange={(e) => void store.fast(e.currentTarget.checked)}
                />
              </label>
            )
          )}
        </div>
        {(store.error || store.syncError || readError) && (
          <p role="alert" className="text-[var(--color-danger-fg)]">
            {t(readError ? 'notifications.readError' : 'notifications.error')}
          </p>
        )}
        <h4 className="font-semibold">{t('notifications.repositories')}</h4>
        {!model.groups.length && (
          <p className="text-fg-muted">{t('notifications.empty')}</p>
        )}
        {model.groups.map(({ id, label, projects }) => (
          <div key={id}>
            <h5 className="mb-2 font-medium text-fg-muted text-xs">{label}</h5>
            <div className="glass-panel divide-y divide-border-default overflow-hidden rounded-xl">
              {projects.map((project) => (
                <button
                  key={project.projectId}
                  type="button"
                  onClick={() => model.open(project)}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-start hover:bg-[var(--glass-hover)]"
                >
                  <span className="wrap-anywhere min-w-0">{project.path}</span>
                  <ChevronRight
                    aria-hidden
                    className="shrink-0 text-fg-muted"
                  />
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>
    );
  },
);
