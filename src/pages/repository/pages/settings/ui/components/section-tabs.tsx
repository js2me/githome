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
    <div class="flex max-w-full flex-wrap items-center gap-2">
      <nav
        aria-label={t('settings.settingsSections')}
        class="flex min-h-[38px] max-w-full flex-wrap items-center gap-1 rounded-xl bg-[var(--glass-control)] p-1"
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
                'flex min-h-[30px] min-w-0 grow cursor-pointer items-center justify-center gap-2 rounded-lg px-2 py-1 font-semibold text-xs sm:px-3 sm:text-sm',
                model.settingsSection === section
                  ? 'bg-[var(--glass-selected)] text-[var(--glass-accent)]'
                  : 'text-fg-muted hover:bg-[var(--glass-hover)]',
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
