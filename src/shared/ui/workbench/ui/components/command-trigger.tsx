import { t } from '@/shared/lib/i18n';
import { Magnifier } from '@/shared/lib/solid/icons';
export function WorkbenchCommandTrigger(_props: { onClick: () => void }) {
  return (
    <button
      type="button"
      class="workbench-command"
      aria-haspopup="dialog"
      aria-label={t('palette.title')}
      aria-keyshortcuts="Control+K Meta+K"
      title={t('palette.trigger')}
      onClick={_props.onClick}
    >
      <Magnifier className="size-4 shrink-0" aria-hidden="true" />
      <kbd aria-hidden="true" class="workbench-key">
        {/Mac|iPad|iPhone/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'}
      </kbd>
    </button>
  );
}
