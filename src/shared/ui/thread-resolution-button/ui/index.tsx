import { ArrowUturnCcwLeft, Check } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';

export const ThreadResolutionButton = observer(
  ({
    className,
    resolved,
    pending,
    disabled,
    onClick,
  }: {
    className?: string;
    resolved: boolean;
    pending: boolean;
    disabled?: boolean;
    onClick: () => void;
  }) => {
    const Icon = resolved ? ArrowUturnCcwLeft : Check;
    const label = resolved
      ? pending
        ? 'review.reopening'
        : 'review.reopenThread'
      : pending
        ? 'review.resolving'
        : 'review.resolveThread';

    return (
      <button
        type="button"
        className={cn(
          'inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-semibold text-xs disabled:cursor-not-allowed disabled:opacity-50 motion-safe:transition-colors',
          resolved
            ? 'border-transparent text-fg-muted enabled:hover:bg-[var(--glass-hover)] enabled:hover:text-fg-default'
            : 'border-info-border bg-brand-tint text-brand-ink enabled:hover:bg-brand-selection',
          className,
        )}
        aria-busy={pending || undefined}
        disabled={pending || disabled}
        onClick={onClick}
      >
        <Icon className="size-3.5 shrink-0" aria-hidden />
        {t(label)}
      </button>
    );
  },
);
