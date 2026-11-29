import { Magnifier } from '@gravity-ui/icons';
import { t } from '@/shared/lib/i18n';

export function WorkbenchCommandTrigger({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      className="workbench-command"
      aria-haspopup="dialog"
      aria-label={t('palette.title')}
      aria-keyshortcuts="Control+K Meta+K"
      onClick={onClick}
    >
      <Magnifier className="size-4 shrink-0" aria-hidden />
      <span className="workbench-command-label">{t('palette.trigger')}</span>
      <span className="workbench-command-short">{t('palette.short')}</span>
      <kbd aria-hidden className="workbench-key">
        {/Mac|iPad|iPhone/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'}
      </kbd>
    </button>
  );
}
