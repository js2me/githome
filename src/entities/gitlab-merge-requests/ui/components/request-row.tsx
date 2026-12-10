import { ChevronRight, CodeFork } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';
import { getLocale, t } from '@/shared/lib/i18n';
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
  author?: { id?: number; username?: string | null };
  avatarUrl?: string | null;
  updatedAt?: string;
  sourceBranch: string;
  targetBranch: string;
  status: ReactNode;
  statusId: string;
  selected?: boolean;
  onSelect: () => void;
}

export const RequestRow = observer((props: Props) => {
  const {
    number,
    title,
    authorName,
    sourceBranch,
    targetBranch,
    statusId,
    updatedAt,
  } = props;
  const date = updatedAt ? new Date(updatedAt) : null;
  return (
    <li
      className={cn(
        'group relative flex w-full flex-wrap items-center gap-2.5 px-3.5 py-3.5 text-left transition-colors hover:bg-[var(--glass-hover)] sm:flex-nowrap sm:gap-4 sm:px-5',
        props.selected && 'bg-[var(--glass-selected)]',
      )}
    >
      <button
        className="absolute inset-0 cursor-pointer focus-visible:-outline-offset-2"
        type="button"
        data-workspace-href={props.href}
        aria-label={props.label}
        aria-describedby={statusId}
        onClick={props.onSelect}
      />
      <div className="min-w-0 basis-full sm:flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="shrink-0 font-medium font-mono text-fg-muted text-xs">
            {number}
          </span>
          <span className="min-w-0 font-semibold text-[15px] leading-snug [overflow-wrap:anywhere]">
            {title}
          </span>
          {props.labels?.map((label) => (
            <LabelChip key={label.name} label={label} />
          ))}
        </div>
        <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 text-fg-muted text-xs">
          <GitlabUserPopover
            user={props.author}
            className="inline-flex min-w-0 max-w-full items-center gap-1.5 [&:is(button)]:relative [&:is(button)]:z-10 [&:is(button)]:text-fg-link"
          >
            <GitlabAvatar
              className="size-5 shrink-0 rounded-full object-cover text-[10px]"
              avatarUrl={props.avatarUrl}
              name={authorName}
            />
            <span className="truncate">{authorName}</span>
          </GitlabUserPopover>
          {date && (
            <time dateTime={updatedAt} title={t('review.lastUpdated')}>
              {Number.isNaN(date.getTime())
                ? updatedAt
                : date.toLocaleString(getLocale(), {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
            </time>
          )}
          <span
            className="inline-flex min-w-0 max-w-full items-center gap-1.5"
            title={`${sourceBranch} → ${targetBranch}`}
          >
            <CodeFork width={13} height={13} className="shrink-0" aria-hidden />
            <span className="truncate font-mono text-[11px]">
              {sourceBranch} → {targetBranch}
            </span>
          </span>
        </div>
      </div>
      <div
        id={statusId}
        className="flex max-w-full flex-wrap items-center gap-x-2 gap-y-1.5 sm:max-w-[50%] sm:justify-end"
      >
        {props.status}
      </div>
      <ChevronRight
        width={16}
        height={16}
        className="hidden shrink-0 text-fg-muted group-hover:text-[var(--glass-accent)] sm:block"
        aria-hidden
      />
    </li>
  );
});
