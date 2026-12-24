import { type Component, createUniqueId, type JSX, mergeProps } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { ArrowRight } from '@/shared/lib/solid/icons';
import { OverviewCardHeader } from './card-header';
export const ActivityCard = (_props: {
  title: string;
  icon: Component<{
    className?: string;
  }>;
  onMore: () => void;
  status?: string;
  isError: boolean;
  listClassName?: string;
  children: JSX.Element;
}) => {
  const _values = mergeProps(
    {
      listClassName: 'px-2',
    },
    _props,
  );
  const headingId = createUniqueId();
  return (
    <section aria-labelledby={headingId} class="glass-panel rounded-lg">
      <OverviewCardHeader
        id={headingId}
        title={_values.title}
        icon={_values.icon}
      />
      {_values.status ? (
        <p
          role={_values.isError ? 'alert' : 'status'}
          class={cn(
            'px-4 py-3 text-sm',
            _values.isError ? 'text-[var(--color-danger-fg)]' : 'text-fg-muted',
          )}
        >
          {_values.status}
        </p>
      ) : (
        <ul
          class={cn(
            'divide-y divide-[var(--glass-border)]',
            _values.listClassName,
          )}
        >
          {_values.children}
        </ul>
      )}
      <div class="border-[var(--glass-border)] border-t px-2 py-1">
        <button
          type="button"
          aria-describedby={headingId}
          onClick={_values.onMore}
          class="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left font-medium text-fg-muted text-sm hover:bg-[var(--glass-hover)] hover:text-fg-default"
        >
          {t('repository.activityMore')}
          <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
};
