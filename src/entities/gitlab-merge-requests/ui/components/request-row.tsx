import { For, type JSX, Show } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { getLocale, t } from '@/shared/lib/i18n';
import { ChevronRight, CodeFork } from '@/shared/lib/solid/icons';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import { LabelChip, type RequestLabel } from '@/shared/ui/label-chip/ui';

interface Props {
  href?: string;
  label: string;
  number: string;
  title: string;
  labels?: readonly RequestLabel[];
  authorName: string;
  author?: {
    id?: number;
    username?: string | null;
  };
  avatarUrl?: string | null;
  updatedAt?: string;
  sourceBranch: string;
  targetBranch: string;
  status: JSX.Element;
  statusId: string;
  selected?: boolean;
  checked?: boolean;
  onSelect: () => void;
}
export const RequestRow = (props: Props) => {
  return (
    <li
      class={cn(
        'group relative flex w-full flex-wrap items-center gap-2.5 px-3.5 py-3.5 text-left transition-colors hover:bg-[var(--glass-hover)] sm:flex-nowrap sm:gap-4 sm:px-5',
        (props.checked ?? props.selected) && 'bg-[var(--glass-selected)]',
      )}
      style={
        props.checked !== undefined
          ? { 'padding-inline-start': '3rem' }
          : undefined
      }
    >
      {props.checked !== undefined ? (
        <label class="absolute inset-0 flex cursor-pointer items-center ps-4 focus-within:outline-2 focus-within:outline-brand focus-within:-outline-offset-2">
          <input
            type="checkbox"
            data-bulk-select
            class="size-4 cursor-pointer accent-brand"
            checked={props.checked}
            aria-label={props.label}
            aria-describedby={props.statusId}
            onChange={props.onSelect}
          />
        </label>
      ) : (
        <button
          class="absolute inset-0 cursor-pointer focus-visible:-outline-offset-2"
          type="button"
          data-workspace-href={props.href}
          aria-label={props.label}
          aria-describedby={props.statusId}
          onClick={props.onSelect}
        />
      )}
      <div class="min-w-0 basis-full sm:flex-1">
        <div class="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span class="max-w-full shrink-0 font-medium font-mono text-fg-muted text-xs [overflow-wrap:anywhere]">
            {props.number}
          </span>
          <span class="min-w-0 font-semibold text-[15px] leading-snug [overflow-wrap:anywhere]">
            {props.title}
          </span>
          <For each={props.labels}>
            {(label) => <LabelChip label={label} />}
          </For>
        </div>
        <div class="mt-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 text-fg-muted text-xs">
          <GitlabUserPopover
            user={props.author}
            className="inline-flex min-w-0 max-w-full items-center gap-1.5 [&:is(button)]:relative [&:is(button)]:z-10 [&:is(button)]:text-fg-link"
          >
            <GitlabAvatar
              className="size-5 shrink-0 rounded-full object-cover text-[10px]"
              avatarUrl={props.avatarUrl}
              name={props.authorName}
            />
            <span class="truncate">{props.authorName}</span>
          </GitlabUserPopover>
          <Show when={props.updatedAt ? new Date(props.updatedAt) : null}>
            {(updated) => (
              <time dateTime={props.updatedAt} title={t('review.lastUpdated')}>
                {Number.isNaN(updated().getTime())
                  ? props.updatedAt
                  : updated().toLocaleString(getLocale(), {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
              </time>
            )}
          </Show>
          <span
            class="inline-flex min-w-0 max-w-full items-center gap-1.5"
            title={`${props.sourceBranch} → ${props.targetBranch}`}
          >
            <CodeFork
              width={13}
              height={13}
              className="shrink-0"
              aria-hidden="true"
            />
            <span class="truncate font-mono text-[11px]">
              {props.sourceBranch} → {props.targetBranch}
            </span>
          </span>
        </div>
      </div>
      <div
        id={props.statusId}
        class="flex max-w-full flex-wrap items-center gap-x-2 gap-y-1.5 sm:max-w-[50%] sm:justify-end"
      >
        {props.status}
      </div>
      {props.checked === undefined && (
        <ChevronRight
          width={16}
          height={16}
          className="hidden shrink-0 text-fg-muted group-hover:text-[var(--glass-accent)] sm:block"
          aria-hidden="true"
        />
      )}
    </li>
  );
};
