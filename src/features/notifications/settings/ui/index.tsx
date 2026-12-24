import { withPropsViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { ChevronRight } from '@/shared/lib/solid/icons';
import { NotificationSettingsVM } from '../model/vm';

const button =
  'glass-control min-h-9 rounded-lg px-3 font-medium disabled:opacity-50';
export const NotificationSettings = withPropsViewModel(
  NotificationSettingsVM,
  ({ model }) => {
    const store = () => model.globals.stores.notifications;
    const state = () => store().state;
    return (
      <section
        aria-labelledby="settings-notifications"
        class="space-y-4 text-sm"
      >
        <h3 id="settings-notifications" class="font-semibold text-lg">
          {t('notifications.title')}
        </h3>
        <div class="glass-panel divide-y divide-border-default rounded-xl">
          <label class="flex cursor-pointer items-center justify-between gap-3 px-4 py-3">
            <span>
              <span class="block font-semibold">
                {t('notifications.enable')}
              </span>
              <span class="mt-1 block text-fg-muted">
                {t('notifications.device')}
              </span>
            </span>
            <input
              type="checkbox"
              class="size-4 shrink-0 accent-brand"
              checked={store().enabled}
              disabled={
                !store().enabled &&
                (store().busy || model.permission === 'unsupported')
              }
              onChange={(e) => void store().setEnabled(e.currentTarget.checked)}
            />
          </label>
          <div class="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <p class="min-w-40 flex-1 text-fg-muted" role="status">
              {model.permission
                ? t(`notifications.${model.permission}`)
                : t('common.loading')}
            </p>
            {model.permission === 'denied' ? (
              <button
                type="button"
                class={button}
                onClick={() => void store().settingsPage()}
              >
                {t('notifications.openSettings')}
              </button>
            ) : (
              model.permission !== 'unsupported' && (
                <button
                  type="button"
                  class={button}
                  disabled={
                    !store().enabled || !store().allowed || store().busy
                  }
                  onClick={() => void store().test()}
                >
                  {t('notifications.test')}
                </button>
              )
            )}
          </div>
          {state()?.fastBlocked ? (
            <div class="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <p class="min-w-40 flex-1 text-fg-muted">
                {t('notifications.fastBlocked')}
              </p>
              <button
                type="button"
                class={button}
                onClick={() => void store().settingsPage()}
              >
                {t('notifications.openSettings')}
              </button>
            </div>
          ) : (
            store().platform?.kind === 'android' && (
              <label class="flex items-center justify-between gap-3 px-4 py-3">
                <span>
                  <span class="block font-semibold">
                    {t('notifications.fast')}
                  </span>
                  <span class="mt-1 block text-fg-muted">
                    {t('notifications.fastHelp')}
                  </span>
                </span>
                <input
                  type="checkbox"
                  class="size-4 shrink-0 accent-brand"
                  checked={!!state()?.fast && store().enabled}
                  disabled={
                    store().busy || store().syncing || !store().watches.length
                  }
                  onChange={(e) => void store().fast(e.currentTarget.checked)}
                />
              </label>
            )
          )}
        </div>
        {(store().error || store().syncError || model.readError) && (
          <p role="alert" class="text-[var(--color-danger-fg)]">
            {t(
              model.readError
                ? 'notifications.readError'
                : 'notifications.error',
            )}
          </p>
        )}
        <h4 class="font-semibold">{t('notifications.repositories')}</h4>
        {!model.groups.length && (
          <p class="text-fg-muted">{t('notifications.empty')}</p>
        )}
        {model.groups.map(({ label, projects }) => (
          <div>
            <h5 class="mb-2 font-medium text-fg-muted text-xs">{label}</h5>
            <div class="glass-panel divide-y divide-border-default overflow-hidden rounded-xl">
              {projects.map((project) => (
                <button
                  type="button"
                  onClick={() => model.open(project)}
                  class="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-start hover:bg-[var(--glass-hover)]"
                >
                  <span class="wrap-anywhere min-w-0">{project.path}</span>
                  <ChevronRight
                    aria-hidden="true"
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
