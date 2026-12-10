import {
  ChevronRight,
  CodeFork,
  CodePullRequest,
  Comment,
} from '@gravity-ui/icons';
import type { ReactNode } from 'react';
import { getLocale, t } from '@/shared/lib/i18n';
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

export const HomeReviewRow = ({
  title,
  href,
  reference,
  path,
  author,
  sourceBranch,
  targetBranch,
  updatedAt,
  comments,
  statuses,
  onSelect,
}: {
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
  statuses: ReactNode;
  onSelect: () => void;
}) => {
  const repositoryStart = path.lastIndexOf('/') + 1;
  return (
    <li className="home-list-item">
      <div className="home-request-row group">
        <button
          className="home-request-open absolute inset-0 cursor-pointer"
          type="button"
          aria-label={`${reference} ${title} · ${path}`}
          data-workspace-href={href}
          onClick={onSelect}
        />
        <span
          className="home-request-icon grid size-7 shrink-0 place-items-center rounded-md"
          aria-hidden
        >
          <CodePullRequest className="size-4" />
        </span>
        <span className="home-request-content">
          <span className="flex min-w-0 items-baseline gap-2 font-mono text-xs">
            <span className="shrink-0 font-mono font-semibold text-[var(--glass-accent)]">
              {reference}
            </span>
            <span className="truncate text-fg-muted" title={path}>
              {repositoryStart > 0 && repositoryStart < path.length ? (
                <>
                  {path.slice(0, repositoryStart)}
                  <span className="home-request-repository">
                    {path.slice(repositoryStart)}
                  </span>
                </>
              ) : (
                path
              )}
            </span>
          </span>
          <span className="mt-1 block font-semibold text-sm leading-snug [overflow-wrap:anywhere]">
            {title}
          </span>
          <span className="home-request-meta">
            {author?.name && (
              <GitlabUserPopover
                className="home-request-detail [&:is(button)]:relative [&:is(button)]:z-10 [&:is(button)]:text-fg-link"
                user={author}
              >
                <GitlabAvatar
                  className="size-4 shrink-0 rounded-full object-cover text-[9px]"
                  avatarUrl={author.avatarUrl}
                  name={author.name}
                />
                <span className="truncate">{author.name}</span>
              </GitlabUserPopover>
            )}
            {sourceBranch && targetBranch && (
              <span
                className="home-request-detail"
                title={`${sourceBranch} → ${targetBranch}`}
              >
                <CodeFork className="size-3.5 shrink-0" aria-hidden />
                <span className="truncate font-mono">
                  {sourceBranch} → {targetBranch}
                </span>
              </span>
            )}
            {updatedAt && (
              <time dateTime={updatedAt} title={t('review.lastUpdated')}>
                {formatUpdatedAt(updatedAt)}
              </time>
            )}
          </span>
        </span>
        <span className="home-request-statuses">
          {statuses}
          {Boolean(comments) && (
            <span
              className="home-request-detail"
              title={t('review.comments2', { v1: comments })}
            >
              <Comment className="size-3.5" aria-hidden />
              <span className="sr-only">{t('review.comments3')} </span>
              {comments}
            </span>
          )}
        </span>
        <ChevronRight
          className="home-request-chevron size-3.5 shrink-0 text-fg-muted group-hover:text-brand"
          aria-hidden
        />
      </div>
    </li>
  );
};
