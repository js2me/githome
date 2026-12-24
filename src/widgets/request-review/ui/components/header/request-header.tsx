import { For, type JSX } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import type { MergeRequestStateSource } from '@/entities/gitlab-merge-requests/model/state';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import {
  ArrowRight,
  ArrowUpRightFromSquare,
  CircleCheck,
  Clock,
  CodeFork,
  Persons,
  TriangleExclamation,
} from '@/shared/lib/solid/icons';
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
  assignees?: {
    id?: number;
    username?: string;
    name?: string;
  }[];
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
  branchIssues: readonly {
    key: string;
    url: string;
  }[];
}
export const RequestHeader = function RequestHeader(_props: {
  mergeRequest: RequestHeaderData;
  isMerging?: boolean;
  provider: 'GitHub' | 'GitLab';
  jira?: JiraLinks;
  projectPath?: JSX.Element;
  actions?: JSX.Element;
  trailingActions?: JSX.Element;
  branchActions?: JSX.Element;
  reactions?: JSX.Element;
  diffStats?: JSX.Element;
}) {
  const mr = derived(() => _props.mergeRequest);
  const author = derived(
    () => mr.value.author?.name || mr.value.author?.username,
  );
  const assignees = derived(() =>
    mr.value.assignees?.filter((user) => user.name || user.username),
  );
  const blocked = derived(
    () =>
      mr.value.has_conflicts || mr.value.merge_status === 'cannot_be_merged',
  );
  const mergeLabel = derived(() =>
    mr.value.has_conflicts
      ? t('review.hasConflicts')
      : mr.value.merge_status &&
        (mergeStates[mr.value.merge_status] ??
          mr.value.merge_status.replaceAll('_', ' ')),
  );
  const getMergeIcon = () =>
    blocked.value
      ? TriangleExclamation
      : mr.value.merge_status === 'can_be_merged'
        ? CircleCheck
        : Clock;
  const toolbarReactions = derived(() =>
    _props.provider === 'GitLab' ? _props.reactions : null,
  );
  const toolbar = derived(() =>
    toolbarReactions.value ||
    _props.actions ||
    _props.trailingActions ||
    mr.value.web_url ? (
      <div class="flex max-w-full flex-wrap items-center gap-1.5">
        {toolbarReactions.value && (
          <div class="me-2.5 min-w-0">{toolbarReactions.value}</div>
        )}
        {_props.actions}
        {mr.value.web_url && (
          <For each={[mr.value.web_url]}>
            {() => (
              <CopyControl
                value={mr.value.web_url!}
                label={t('review.copyMergeRequestLink')}
                showLabel={_props.provider === 'GitLab'}
              />
            )}
          </For>
        )}
        {_props.provider === 'GitHub' && mr.value.web_url && (
          <a
            class={cn(actionClass, 'no-underline')}
            href={mr.value.web_url}
            target="_blank"
            rel="noreferrer"
            aria-label={t('forge.openOnProvider')}
            title={t('forge.openOnProvider')}
          >
            <span class="sr-only @xs:not-sr-only">{_props.provider}</span>
            <ArrowUpRightFromSquare aria-hidden="true" width={14} height={14} />
          </a>
        )}
        {_props.trailingActions}
      </div>
    ) : null,
  );
  return (
    <header
      aria-label={t('review.mergeRequestSummary')}
      class="@container min-w-0"
    >
      <MergeRequestTitle
        mergeRequest={mr.value}
        isMerging={_props.isMerging}
        beforeTitle={
          _props.provider === 'GitHub' && (
            <div class="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <div class="flex min-w-0 max-w-full items-center gap-2 text-fg-muted text-xs">
                {_props.projectPath}
                <span class="shrink-0 rounded-md border border-border-default px-1.5 py-0.5 font-medium font-mono text-fg-muted">
                  #{mr.value.iid}
                </span>
              </div>
              {toolbar.value}
            </div>
          )
        }
        afterBranches={_props.provider === 'GitLab' && toolbar.value}
        branches={
          <div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
            <div class="flex min-w-0 max-w-full items-center gap-1.5 rounded-lg border border-border-default bg-canvas-default/75 p-1 @md:ps-2 text-fg-muted">
              <CodeFork
                aria-hidden="true"
                width={15}
                height={15}
                className="@md:block hidden shrink-0"
              />
              <For each={[`source-${mr.value.source_branch}`]}>
                {() => (
                  <CopyControl
                    branch="source"
                    value={mr.value.source_branch}
                    label={t('review.copySourceBranch')}
                  />
                )}
              </For>
              <ArrowRight
                aria-hidden="true"
                width={14}
                height={14}
                className="shrink-0 text-fg-link"
              />
              <For each={[`target-${mr.value.target_branch}`]}>
                {() => (
                  <CopyControl
                    branch="target"
                    value={mr.value.target_branch}
                    label={t('review.copyTargetBranch')}
                  />
                )}
              </For>
            </div>
            {_props.branchActions}
            {_props.jira?.branchIssues.map(({ key, url }) => (
              <a
                class="inline-flex items-center gap-1 rounded-sm font-medium text-fg-link text-xs underline underline-offset-2"
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t('review.openIssueInJira', {
                  v1: key,
                })}
              >
                {key}
                <ArrowUpRightFromSquare
                  aria-hidden="true"
                  width={12}
                  height={12}
                />
              </a>
            ))}
            {mr.value.state === 'opened' &&
              !_props.isMerging &&
              mergeLabel.value && (
                <span
                  class={cn(
                    'inline-flex max-w-full items-center gap-1.5 rounded-full bg-current/10 px-2 py-1 font-medium text-xs',
                    blocked.value
                      ? 'text-[var(--color-danger-fg)]'
                      : mr.value.merge_status === 'can_be_merged'
                        ? 'text-[var(--color-success-fg)]'
                        : 'text-fg-muted',
                  )}
                >
                  <Dynamic
                    component={getMergeIcon()}
                    aria-hidden="true"
                    width={15}
                    height={15}
                    className="shrink-0"
                  />
                  {mergeLabel.value}
                </span>
              )}
          </div>
        }
      >
        {_props.jira?.titleParts.map(({ text, key, url }) =>
          key && url ? (
            <a
              class="rounded-sm text-fg-link underline decoration-1 underline-offset-4 hover:decoration-2"
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('review.openIssueInJira', {
                v1: key,
              })}
            >
              {text}
            </a>
          ) : (
            text
          ),
        ) ?? mr.value.title}
      </MergeRequestTitle>

      <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-3 pb-1">
        <div class="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-1.5 text-fg-muted text-xs">
          <div class="flex min-w-0 items-center gap-2">
            {author.value && (
              <GitlabAvatar
                className="size-5 shrink-0 rounded-md object-cover"
                avatarUrl={mr.value.author?.avatar_url}
                name={author.value}
              />
            )}
            <div class="min-w-0">
              {author.value && (
                <GitlabUserPopover
                  className="font-medium text-fg-default [overflow-wrap:anywhere]"
                  user={mr.value.author}
                >
                  {author.value}
                </GitlabUserPopover>
              )}
              {mr.value.created_at && (
                <div>
                  {t('review.created')}{' '}
                  <Timestamp value={mr.value.created_at} />
                </div>
              )}
            </div>
          </div>
          {Boolean(assignees.value?.length) && (
            <div
              class="inline-flex max-w-full items-center gap-1.5"
              title={t('review.assignees')}
            >
              <Persons
                aria-hidden="true"
                width={15}
                height={15}
                className="shrink-0"
              />
              <span class="min-w-0">
                <span class="block">
                  {assignees.value?.length === 1
                    ? t('review.assignee')
                    : t('review.assignees')}
                </span>
                <span class="font-medium text-fg-default [overflow-wrap:anywhere]">
                  {assignees.value?.map((user, index) => (
                    <>
                      {index > 0 && ', '}
                      <GitlabUserPopover user={user}>
                        {user.name || user.username}
                      </GitlabUserPopover>
                    </>
                  ))}
                </span>
              </span>
            </div>
          )}
          {_props.diffStats}
        </div>
        {_props.provider === 'GitHub' && _props.reactions}
      </div>
    </header>
  );
};
