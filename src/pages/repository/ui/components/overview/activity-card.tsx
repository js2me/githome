import { ArrowRight } from '@gravity-ui/icons';
import { type ComponentType, type ReactNode, useId } from 'react';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';

export const ActivityCard = ({
  title,
  icon: Icon,
  onMore,
  status,
  isError,
  listClassName = 'px-2',
  children,
}: {
  title: string;
  icon: ComponentType<{ className?: string }>;
  onMore: () => void;
  status?: string;
  isError: boolean;
  listClassName?: string;
  children: ReactNode;
}) => {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="glass-panel rounded-lg">
      <h3
        id={headingId}
        className="flex items-center gap-2 border-[var(--glass-border)] border-b px-4 py-3 font-semibold text-sm"
      >
        <Icon className="size-4 shrink-0 text-fg-muted" aria-hidden />
        {title}
      </h3>
      {status ? (
        <p
          role={isError ? 'alert' : 'status'}
          className={cn(
            'px-4 py-3 text-sm',
            isError ? 'text-[var(--color-danger-fg)]' : 'text-fg-muted',
          )}
        >
          {status}
        </p>
      ) : (
        <ul
          className={cn('divide-y divide-[var(--glass-border)]', listClassName)}
        >
          {children}
        </ul>
      )}
      <div className="border-[var(--glass-border)] border-t px-2 py-1">
        <button
          type="button"
          aria-describedby={headingId}
          onClick={onMore}
          className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left font-medium text-fg-muted text-sm hover:bg-[var(--glass-hover)] hover:text-fg-default"
        >
          {t('repository.activityMore')}
          <ArrowRight className="size-4 shrink-0" aria-hidden />
        </button>
      </div>
    </section>
  );
};
