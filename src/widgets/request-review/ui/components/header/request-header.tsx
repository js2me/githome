import {
  ArrowRight,
  ArrowUpRightFromSquare,
  CircleCheck,
  Clock,
  CodeFork,
  Persons,
  TriangleExclamation,
} from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { Fragment, type ReactNode } from 'react';
import type { MergeRequestStateSource } from '@/entities/gitlab-merge-requests/model/state';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import { actionClass } from './action-classes';
import { CopyControl } from './copy-control';
import { MergeRequestTitle } from './request-title';
import { Timestamp } from './timestamp';

const mergeStates: Record<string, string> = {
  get can_be_merged() {
    return t('review.noConflicts');
  },
  get cannot_be_merged() {
    return t('review.mergeBlocked');
  },
  get cannot_be_merged_recheck() {
    return t('review.recheckingMerge');
  },
  get checking() {
    return t('review.checkingMerge');
  },
  get unchecked() {
    return t('review.mergeNotCheckedYet');
  },
};

interface RequestHeaderData extends MergeRequestStateSource {
  iid: number;
  title: string;
  web_url?: string;
  source_branch: string;
  target_branch: string;
  author?: {
    id?: number;
    name?: string;
    username?: string;
    avatar_url?: string | null;
  };
  assignees?: { id?: number; username?: string; name?: string }[];
  merge_status?: string;
  has_conflicts?: boolean;
  created_at?: string;
}

interface JiraLinks {
  titleParts: readonly {
    text: string;
    key?: string;
    url?: string;
    offset: number;
  }[];
  jiraProjects: ReadonlyMap<string, string>;
  branchIssues: readonly { key: string; url: string }[];
}

export const RequestHeader = observer(function RequestHeader({
  mergeRequest,
  isMerging,
  jira,
  provider,
  projectPath,
  actions,
  branchActions,
  reactions,
  diffStats,
}: {
  mergeRequest: RequestHeaderData;
  isMerging?: boolean;
  provider: 'GitHub' | 'GitLab';
  jira?: JiraLinks;
  projectPath?: ReactNode;
  actions?: ReactNode;
  branchActions?: ReactNode;
  reactions?: ReactNode;
  diffStats?: ReactNode;
}) {
  const mr = mergeRequest;
  const author = mr.author?.name || mr.author?.username;
  const assignees = mr.assignees?.filter((user) => user.name || user.username);
  const blocked = mr.has_conflicts || mr.merge_status === 'cannot_be_merged';
  const mergeLabel = mr.has_conflicts
    ? t('review.hasConflicts')
    : mr.merge_status &&
      (mergeStates[mr.merge_status] ?? mr.merge_status.replaceAll('_', ' '));
  const MergeIcon = blocked
    ? TriangleExclamation
    : mr.merge_status === 'can_be_merged'
      ? CircleCheck
      : Clock;

  const toolbarReactions = provider === 'GitLab' ? reactions : null;
  const toolbar =
    toolbarReactions || actions || mr.web_url || jira?.jiraProjects.size ? (
      <div className="flex max-w-full flex-wrap items-center gap-1.5">
        {toolbarReactions && (
          <div className="me-2.5 min-w-0">{toolbarReactions}</div>
        )}
        {actions}
        {mr.web_url && (
          <CopyControl
            key={mr.web_url}
            value={mr.web_url}
            label={t('review.copyMergeRequestLink')}
            showLabel={provider === 'GitLab'}
          />
        )}
        {Array.from(jira?.jiraProjects ?? [], ([url, projectKey]) => (
          <a
            key={url}
            className={cn(actionClass, 'max-w-full no-underline')}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t('review.openProjectInJira', {
              v1: projectKey,
            })}
            title={t('review.openProjectInJira', { v1: projectKey })}
          >
            <span className="truncate">Jira · {projectKey}</span>
            <ArrowUpRightFromSquare
              aria-hidden="true"
              width={14}
              height={14}
              className="shrink-0"
            />
          </a>
        ))}
        {provider === 'GitHub' && mr.web_url && (
          <a
            className={cn(actionClass, 'no-underline')}
            href={mr.web_url}
            target="_blank"
            rel="noreferrer"
            aria-label={t('forge.openOnProvider')}
            title={t('forge.openOnProvider')}
          >
            <span className="sr-only @xs:not-sr-only">{provider}</span>
            <ArrowUpRightFromSquare aria-hidden="true" width={14} height={14} />
          </a>
        )}
      </div>
    ) : null;

  return (
    <header
      aria-label={t('review.mergeRequestSummary')}
      className="@container min-w-0"
    >
      <MergeRequestTitle
        mergeRequest={mr}
        isMerging={isMerging}
        beforeTitle={
          provider === 'GitHub' && (
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <div className="flex min-w-0 max-w-full items-center gap-2 text-fg-muted text-xs">
                {projectPath}
                <span className="shrink-0 rounded-md border border-border-default px-1.5 py-0.5 font-medium font-mono text-fg-muted">
                  #{mr.iid}
                </span>
              </div>
              {toolbar}
            </div>
          )
        }
        afterBranches={provider === 'GitLab' && toolbar}
        branches={
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
            <div className="flex min-w-0 max-w-full items-center gap-1.5 rounded-lg border border-border-default bg-canvas-default/75 p-1 @md:ps-2 text-fg-muted">
              <CodeFork
                aria-hidden="true"
                width={15}
                height={15}
                className="@md:block hidden shrink-0"
              />
              <CopyControl
                key={`source-${mr.source_branch}`}
                branch="source"
                value={mr.source_branch}
                label={t('review.copySourceBranch')}
              />
              <ArrowRight
                aria-hidden="true"
                width={14}
                height={14}
                className="shrink-0 text-fg-link"
              />
              <CopyControl
                key={`target-${mr.target_branch}`}
                branch="target"
                value={mr.target_branch}
                label={t('review.copyTargetBranch')}
              />
            </div>
            {branchActions}
            {jira?.branchIssues.map(({ key, url }) => (
              <a
                key={key}
                className="inline-flex items-center gap-1 rounded-sm font-medium text-fg-link text-xs underline underline-offset-2"
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t('review.openIssueInJira', { v1: key })}
              >
                {key}
                <ArrowUpRightFromSquare
                  aria-hidden="true"
                  width={12}
                  height={12}
                />
              </a>
            ))}
            {mr.state === 'opened' && !isMerging && mergeLabel && (
              <span
                className={cn(
                  'inline-flex max-w-full items-center gap-1.5 rounded-full bg-current/10 px-2 py-1 font-medium text-xs',
                  blocked
                    ? 'text-[var(--color-danger-fg)]'
                    : mr.merge_status === 'can_be_merged'
                      ? 'text-[var(--color-success-fg)]'
                      : 'text-fg-muted',
                )}
              >
                <MergeIcon
                  aria-hidden="true"
                  width={15}
                  height={15}
                  className="shrink-0"
                />
                {mergeLabel}
              </span>
            )}
          </div>
        }
      >
        {jira?.titleParts.map(({ text, key, url, offset }) =>
          key && url ? (
            <a
              key={offset}
              className="rounded-sm text-fg-link underline decoration-1 underline-offset-4 hover:decoration-2"
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('review.openIssueInJira', { v1: key })}
            >
              {text}
            </a>
          ) : (
            text
          ),
        ) ?? mr.title}
      </MergeRequestTitle>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-3 pb-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-1.5 text-fg-muted text-xs">
          <div className="flex min-w-0 items-center gap-2">
            {author && (
              <GitlabAvatar
                className="size-5 shrink-0 rounded-md object-cover"
                avatarUrl={mr.author?.avatar_url}
                name={author}
              />
            )}
            <div className="min-w-0">
              {author && (
                <GitlabUserPopover
                  className="font-medium text-fg-default [overflow-wrap:anywhere]"
                  user={mr.author}
                >
                  {author}
                </GitlabUserPopover>
              )}
              {mr.created_at && (
                <div>
                  {t('review.created')} <Timestamp value={mr.created_at} />
                </div>
              )}
            </div>
          </div>
          {Boolean(assignees?.length) && (
            <div
              className="inline-flex max-w-full items-center gap-1.5"
              title={t('review.assignees')}
            >
              <Persons
                aria-hidden="true"
                width={15}
                height={15}
                className="shrink-0"
              />
              <span className="min-w-0">
                <span className="block">
                  {assignees?.length === 1
                    ? t('review.assignee')
                    : t('review.assignees')}
                </span>
                <span className="font-medium text-fg-default [overflow-wrap:anywhere]">
                  {assignees?.map((user, index) => (
                    <Fragment key={user.id ?? user.username ?? index}>
                      {index > 0 && ', '}
                      <GitlabUserPopover user={user}>
                        {user.name || user.username}
                      </GitlabUserPopover>
                    </Fragment>
                  ))}
                </span>
              </span>
            </div>
          )}
          {diffStats}
        </div>
        {provider === 'GitHub' && reactions}
      </div>
    </header>
  );
});
