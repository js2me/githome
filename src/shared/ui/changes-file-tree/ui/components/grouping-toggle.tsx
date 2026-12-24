import { createMemo } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { Layers } from '@/shared/lib/solid/icons';
import {
  changesTreeGrouping,
  toggleChangesTreeGrouping,
} from '../../model/grouping-preference';
export const ChangesFileGroupingToggle = () => {
  const grouped = createMemo(() => changesTreeGrouping.get());
  const label = createMemo(() => t('review.groupFiles'));
  return (
    <button
      type="button"
      aria-pressed={grouped()}
      aria-label={label()}
      title={label()}
      class={cn(
        'glass-control inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-accent-blue',
        grouped()
          ? 'bg-[var(--color-brand-tint)] text-accent-blue'
          : 'text-fg-muted',
      )}
      onClick={toggleChangesTreeGrouping}
    >
      <Layers className="size-4" aria-hidden="true" />
    </button>
  );
};
