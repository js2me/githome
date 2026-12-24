import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { ListCheck } from '@/shared/lib/solid/icons';
import './auto-review-toggle.css';
export const AutoReviewToggle = (_props: {
  checked: boolean;
  onToggle: () => void;
}) => {
  const label = derived(() => t('review.autoMarkAsViewed'));
  return (
    <button
      type="button"
      role="switch"
      aria-checked={_props.checked}
      aria-label={label.value}
      title={label.value}
      class={cn(
        'auto-review-toggle glass-control ms-auto inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-accent-blue',
        _props.checked
          ? 'bg-[var(--color-brand-tint)] text-accent-blue'
          : 'text-fg-muted',
      )}
      onClick={_props.onToggle}
    >
      <ListCheck className="size-4" aria-hidden="true" />
    </button>
  );
};
