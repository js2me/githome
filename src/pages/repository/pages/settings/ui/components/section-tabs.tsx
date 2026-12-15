import { Bell, ShieldCheck } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import type { RepositoryPageVM } from '../../../../model/vm';

export const SectionTabs = observer(
  ({ model }: { model: RepositoryPageVM }) => (
    <nav
      aria-label={t('settings.settingsSections')}
      className="flex min-h-[38px] max-w-full items-center gap-1 rounded-xl bg-[var(--glass-control)] p-1"
    >
      {(
        [
          [false, 'protection.title', ShieldCheck],
          [true, 'notifications.title', Bell],
        ] as const
      ).map(([notifications, label, Icon]) => (
        <button
          key={label}
          type="button"
          aria-current={
            model.notificationSettingsOpen === notifications
              ? 'page'
              : undefined
          }
          onClick={() => model.showNotificationSettings(notifications)}
          className={cn(
            'flex min-h-[30px] min-w-0 cursor-pointer items-center justify-center gap-2 rounded-lg px-2 py-1 font-semibold text-xs sm:px-3 sm:text-sm',
            model.notificationSettingsOpen === notifications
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
