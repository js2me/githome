import { Dynamic } from 'solid-js/web';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { ArrowUturnCcwLeft, Check } from '@/shared/lib/solid/icons';
export const ThreadResolutionButton = (_props: {
  className?: string;
  resolved: boolean;
  pending: boolean;
  disabled?: boolean;
  onClick: () => void;
}) => {
  const getIcon = () => (_props.resolved ? ArrowUturnCcwLeft : Check);
  const label = derived(() =>
    _props.resolved
      ? _props.pending
        ? 'review.reopening'
        : 'review.reopenThread'
      : _props.pending
        ? 'review.resolving'
        : 'review.resolveThread',
  );
  return (
    <button
      type="button"
      class={cn(
        'inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-semibold text-xs disabled:cursor-not-allowed disabled:opacity-50 motion-safe:transition-colors',
        _props.resolved
          ? 'border-transparent text-fg-muted enabled:hover:bg-[var(--glass-hover)] enabled:hover:text-fg-default'
          : 'border-info-border bg-brand-tint text-brand-ink enabled:hover:bg-brand-selection',
        _props.className,
      )}
      aria-busy={_props.pending || undefined}
      disabled={_props.pending || _props.disabled}
      onClick={_props.onClick}
    >
      <Dynamic
        component={getIcon()}
        className="size-3.5 shrink-0"
        aria-hidden="true"
      />
      {t(label.value)}
    </button>
  );
};
