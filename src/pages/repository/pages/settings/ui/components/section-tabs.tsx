import { Bell, Clock, ShieldCheck } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import type { RepositoryPageVM } from '../../../../model/vm';

export const SectionTabs = observer(
  ({ model }: { model: RepositoryPageVM }) => (
    <nav
      aria-label={t('settings.settingsSections')}
      className="flex min-h-[38px] max-w-full flex-wrap items-center gap-1 rounded-xl bg-[var(--glass-control)] p-1"
    >
      {(
        [
          ['protection', 'protection.title', ShieldCheck],
          ['notifications', 'notifications.title', Bell],
          ['auto-close', 'autoClose.title', Clock],
        ] as const
      ).map(([section, label, Icon]) => (
        <button
          key={label}
          type="button"
          aria-current={model.settingsSection === section ? 'page' : undefined}
          onClick={() => model.showSettingsSection(section)}
          className={cn(
            'flex min-h-[30px] min-w-0 grow cursor-pointer items-center justify-center gap-2 rounded-lg px-2 py-1 font-semibold text-xs sm:px-3 sm:text-sm',
            model.settingsSection === section
              ? 'bg-[var(--glass-selected)] text-[var(--glass-accent)]'
              : 'text-fg-muted hover:bg-[var(--glass-hover)]',
          )}
        >
          <Icon className="hidden size-4 shrink-0 sm:block" aria-hidden />
          {t(label)}
        </button>
      ))}
    </nav>
  ),
);
