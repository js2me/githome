import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { Layers } from '@/shared/lib/solid/icons';
import {
  changesTreeGrouping,
  toggleChangesTreeGrouping,
} from '../../model/grouping-preference';
export const ChangesFileGroupingToggle = () => {
  const grouped = derived(() => changesTreeGrouping.get());
  const label = derived(() => t('review.groupFiles'));
  return (
    <button
      type="button"
      aria-pressed={grouped.value}
      aria-label={label.value}
      title={label.value}
      class={cn(
        'glass-control inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-accent-blue',
        grouped.value
          ? 'bg-[var(--color-brand-tint)] text-accent-blue'
          : 'text-fg-muted',
      )}
      onClick={toggleChangesTreeGrouping}
    >
      <Layers className="size-4" aria-hidden="true" />
    </button>
  );
};
