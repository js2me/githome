import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { ResourceManagement } from '@/features/resource-management/ui';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { Bell, Clock, ShieldCheck } from '@/shared/lib/solid/icons';
import { RepositoryPageVM } from '../../../../model/vm';

const sections = [
  ['protection', 'protection.title', ShieldCheck],
  ['notifications', 'notifications.title', Bell],
  ['auto-close', 'autoClose.title', Clock],
] as const;

export const SectionTabs = () => {
  const model = useViewModel(RepositoryPageVM);

  return (
    <div class="flex max-w-full flex-wrap items-center gap-2 max-sm:w-full">
      <select
        class="gh-input sm:hidden! min-w-0 flex-1 text-sm!"
        aria-label={t('settings.settingsSections')}
        value={model.settingsSection}
        onChange={(event) => {
          const next = sections.find(
            ([key]) => key === event.currentTarget.value,
          );
          if (next) model.showSettingsSection(next[0]);
        }}
      >
        <For each={sections}>
          {([key, label]) => <option value={key}>{t(label)}</option>}
        </For>
      </select>
      <nav
        aria-label={t('settings.settingsSections')}
        class="hidden max-w-full flex-wrap items-center gap-1 sm:flex"
      >
        <For each={sections}>
          {([section, label, Icon]) => (
            <button
              type="button"
              aria-current={
                model.settingsSection === section ? 'page' : undefined
              }
              onClick={() => model.showSettingsSection(section)}
              class={cn(
                'gh-btn gh-btn-quiet min-w-0 grow',
                model.settingsSection === section
                  ? 'bg-[var(--glass-selected)]! font-semibold! text-[var(--glass-accent)]!'
                  : 'text-fg-muted',
              )}
            >
              <Icon
                className="hidden size-4 shrink-0 sm:block"
                aria-hidden="true"
              />
              {t(label)}
            </button>
          )}
        </For>
      </nav>
      {model.projectId && (
        <ResourceManagement
          subject={{ kind: 'projects', id: model.projectId }}
        />
      )}
    </div>
  );
};
