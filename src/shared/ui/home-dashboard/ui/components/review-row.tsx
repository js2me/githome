import type { JSX } from 'solid-js';
import { createMemo } from 'solid-js';
import { getLocale, t } from '@/shared/lib/i18n';
import {
  ChevronRight,
  CodeFork,
  CodePullRequest,
  Comment,
} from '@/shared/lib/solid/icons';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import './review-row.css';

const formatUpdatedAt = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString(getLocale(), {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
};
export const HomeReviewRow = (props: {
  title: string;
  href: string;
  reference: string;
  path: string;
  author?: {
    id?: number;
    username?: string;
    name: string;
    avatarUrl?: string | null;
  };
  sourceBranch?: string;
  targetBranch?: string;
  updatedAt?: string;
  comments?: number;
  statuses: JSX.Element;
  onSelect: () => void;
}) => {
  const repositoryStart = createMemo(() => props.path.lastIndexOf('/') + 1);
  return (
    <li class="home-list-item">
      <div class="home-request-row group">
        <button
          class="home-request-open absolute inset-0 cursor-pointer"
          type="button"
          aria-label={`${props.reference} ${props.title} · ${props.path}`}
          data-workspace-href={props.href}
          onClick={props.onSelect}
        />
        <span
          class="home-request-icon grid size-7 shrink-0 place-items-center rounded-md"
          aria-hidden="true"
        >
          <CodePullRequest className="size-4" />
        </span>
        <span class="home-request-content">
          <span class="flex min-w-0 items-baseline gap-2 font-mono text-xs">
            <span class="shrink-0 font-mono font-semibold text-[var(--glass-accent)]">
              {props.reference}
            </span>
            <span class="truncate text-fg-muted" title={props.path}>
              {repositoryStart() > 0 &&
              repositoryStart() < props.path.length ? (
                <>
                  {props.path.slice(0, repositoryStart())}
                  <span class="home-request-repository">
                    {props.path.slice(repositoryStart())}
                  </span>
                </>
              ) : (
                props.path
              )}
            </span>
          </span>
          <span class="mt-1 block font-semibold text-sm leading-snug [overflow-wrap:anywhere]">
            {props.title}
          </span>
          <span class="home-request-meta">
            {props.author?.name && (
              <GitlabUserPopover
                className="home-request-detail [&:is(button)]:relative [&:is(button)]:z-10 [&:is(button)]:text-fg-link"
                user={props.author}
              >
                <GitlabAvatar
                  className="size-4 shrink-0 rounded-full object-cover text-[9px]"
                  avatarUrl={props.author.avatarUrl}
                  name={props.author.name}
                />
                <span class="truncate">{props.author.name}</span>
              </GitlabUserPopover>
            )}
            {props.sourceBranch && props.targetBranch && (
              <span
                class="home-request-detail"
                title={`${props.sourceBranch} → ${props.targetBranch}`}
              >
                <CodeFork className="size-3.5 shrink-0" aria-hidden="true" />
                <span class="truncate font-mono">
                  {props.sourceBranch} → {props.targetBranch}
                </span>
              </span>
            )}
            {props.updatedAt && (
              <time dateTime={props.updatedAt} title={t('review.lastUpdated')}>
                {formatUpdatedAt(props.updatedAt)}
              </time>
            )}
          </span>
        </span>
        <span class="home-request-statuses">
          {props.statuses}
          {Boolean(props.comments) && (
            <span
              class="home-request-detail"
              title={t('review.comments2', {
                v1: props.comments,
              })}
            >
              <Comment className="size-3.5" aria-hidden="true" />
              <span class="sr-only">{t('review.comments3')} </span>
              {props.comments}
            </span>
          )}
        </span>
        <ChevronRight
          className="home-request-chevron size-3.5 shrink-0 text-fg-muted group-hover:text-brand"
          aria-hidden="true"
        />
      </div>
    </li>
  );
};
