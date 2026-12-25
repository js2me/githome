import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import type { AppSettings } from '../../../model/app-settings';
export const SystemLinksSetting = ({ model }: { model: AppSettings }) => {
  return (
    <Show when={model.systemLinks?.available || model.systemLinksError}>
      <section class="glass-panel mt-6 rounded-xl px-4 py-3">
        <label class="flex items-center justify-between gap-3">
          <span>
            <span class="block font-semibold text-sm">
              {t('settings.systemLinks')}
            </span>
            <span class="mt-1 block text-fg-muted text-sm">
              {t('settings.systemLinksDescription')}
            </span>
          </span>
          <input
            type="checkbox"
            class="size-4 shrink-0 accent-brand"
            checked={model.systemLinks?.enabled}
            disabled={
              !model.systemLinks?.available ||
              model.systemLinksBusy ||
              (!model.systemLinks?.enabled && !model.hasGitlabConnections)
            }
            onChange={() => void model.toggleSystemLinks()}
          />
        </label>
        {!model.systemLinks?.enabled && !model.hasGitlabConnections && (
          <p class="mt-2 text-fg-muted text-sm">
            {t('settings.systemLinksNoGitlab')}
          </p>
        )}
        {model.systemLinksError && (
          <p role="alert" class="mt-2 text-red-700 text-sm dark:text-red-300">
            {t('settings.systemLinksError')}
          </p>
        )}
      </section>
    </Show>
  );
};
