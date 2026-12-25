import { type Component, createUniqueId, type JSX } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { ArrowRight } from '@/shared/lib/solid/icons';
import { OverviewCardHeader } from './card-header';
export const ActivityCard = (props: {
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
  const headingId = createUniqueId();
  return (
    <section aria-labelledby={headingId} class="glass-panel rounded-lg">
      <OverviewCardHeader
        id={headingId}
        title={props.title}
        icon={props.icon}
      />
      {props.status ? (
        <p
          role={props.isError ? 'alert' : 'status'}
          class={cn(
            'px-4 py-3 text-sm',
            props.isError ? 'text-[var(--color-danger-fg)]' : 'text-fg-muted',
          )}
        >
          {props.status}
        </p>
      ) : (
        <ul
          class={cn(
            'divide-y divide-[var(--glass-border)]',
            props.listClassName ?? 'px-2',
          )}
        >
          {props.children}
        </ul>
      )}
      <div class="border-[var(--glass-border)] border-t px-2 py-1">
        <button
          type="button"
          aria-describedby={headingId}
          onClick={props.onMore}
          class="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left font-medium text-fg-muted text-sm hover:bg-[var(--glass-hover)] hover:text-fg-default"
        >
          {t('repository.activityMore')}
          <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
};
