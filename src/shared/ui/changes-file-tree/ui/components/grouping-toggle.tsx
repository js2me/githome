import { Layers } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import {
  changesTreeGrouping,
  toggleChangesTreeGrouping,
} from '../../model/grouping-preference';

export const ChangesFileGroupingToggle = observer(() => {
  const grouped = changesTreeGrouping.get();
  const label = t('review.groupFiles');

  return (
    <button
      type="button"
      aria-pressed={grouped}
      aria-label={label}
      title={label}
      className={cn(
        'glass-control inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-accent-blue',
        grouped
          ? 'bg-[var(--color-brand-tint)] text-accent-blue'
          : 'text-fg-muted',
      )}
      onClick={toggleChangesTreeGrouping}
    >
      <Layers className="size-4" aria-hidden />
    </button>
  );
});
