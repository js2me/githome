import type { JSX } from 'solid-js';
import { getLocale, t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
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
export const HomeReviewRow = (_props: {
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
  const repositoryStart = derived(() => _props.path.lastIndexOf('/') + 1);
  return (
    <li class="home-list-item">
      <div class="home-request-row group">
        <button
          class="home-request-open absolute inset-0 cursor-pointer"
          type="button"
          aria-label={`${_props.reference} ${_props.title} · ${_props.path}`}
          data-workspace-href={_props.href}
          onClick={_props.onSelect}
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
              {_props.reference}
            </span>
            <span class="truncate text-fg-muted" title={_props.path}>
              {repositoryStart.value > 0 &&
              repositoryStart.value < _props.path.length ? (
                <>
                  {_props.path.slice(0, repositoryStart.value)}
                  <span class="home-request-repository">
                    {_props.path.slice(repositoryStart.value)}
                  </span>
                </>
              ) : (
                _props.path
              )}
            </span>
          </span>
          <span class="mt-1 block font-semibold text-sm leading-snug [overflow-wrap:anywhere]">
            {_props.title}
          </span>
          <span class="home-request-meta">
            {_props.author?.name && (
              <GitlabUserPopover
                className="home-request-detail [&:is(button)]:relative [&:is(button)]:z-10 [&:is(button)]:text-fg-link"
                user={_props.author}
              >
                <GitlabAvatar
                  className="size-4 shrink-0 rounded-full object-cover text-[9px]"
                  avatarUrl={_props.author.avatarUrl}
                  name={_props.author.name}
                />
                <span class="truncate">{_props.author.name}</span>
              </GitlabUserPopover>
            )}
            {_props.sourceBranch && _props.targetBranch && (
              <span
                class="home-request-detail"
                title={`${_props.sourceBranch} → ${_props.targetBranch}`}
              >
                <CodeFork className="size-3.5 shrink-0" aria-hidden="true" />
                <span class="truncate font-mono">
                  {_props.sourceBranch} → {_props.targetBranch}
                </span>
              </span>
            )}
            {_props.updatedAt && (
              <time dateTime={_props.updatedAt} title={t('review.lastUpdated')}>
                {formatUpdatedAt(_props.updatedAt)}
              </time>
            )}
          </span>
        </span>
        <span class="home-request-statuses">
          {_props.statuses}
          {Boolean(_props.comments) && (
            <span
              class="home-request-detail"
              title={t('review.comments2', {
                v1: _props.comments,
              })}
            >
              <Comment className="size-3.5" aria-hidden="true" />
              <span class="sr-only">{t('review.comments3')} </span>
              {_props.comments}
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
