import { createMemo, For, type JSX, Show } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import type { MergeRequestStateSource } from '@/entities/gitlab-merge-requests/model/state';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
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
export const RequestHeader = function RequestHeader(props: {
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
  const author = () =>
    props.mergeRequest.author?.name || props.mergeRequest.author?.username;
  const assignees = createMemo(() =>
    props.mergeRequest.assignees?.filter((user) => user.name || user.username),
  );
  const blocked = () =>
    props.mergeRequest.has_conflicts ||
    props.mergeRequest.merge_status === 'cannot_be_merged';
  const mergeLabel = createMemo(() =>
    props.mergeRequest.has_conflicts
      ? t('review.hasConflicts')
      : props.mergeRequest.merge_status &&
        (mergeStates[props.mergeRequest.merge_status] ??
          props.mergeRequest.merge_status.replaceAll('_', ' ')),
  );
  const getMergeIcon = () =>
    blocked()
      ? TriangleExclamation
      : props.mergeRequest.merge_status === 'can_be_merged'
        ? CircleCheck
        : Clock;
  const toolbarReactions = () =>
    props.provider === 'GitLab' ? props.reactions : null;
  const toolbar = createMemo(() =>
    toolbarReactions() ||
    props.actions ||
    props.trailingActions ||
    props.mergeRequest.web_url ? (
      <div class="flex max-w-full flex-wrap items-center gap-1.5">
        {toolbarReactions() && (
          <div class="me-2.5 min-w-0">{toolbarReactions()}</div>
        )}
        {props.actions}
        {props.mergeRequest.web_url && (
          <For each={[props.mergeRequest.web_url]}>
            {() => (
              <CopyControl
                value={props.mergeRequest.web_url!}
                label={t('review.copyMergeRequestLink')}
                showLabel={props.provider === 'GitLab'}
              />
            )}
          </For>
        )}
        {props.provider === 'GitHub' && props.mergeRequest.web_url && (
          <a
            class={cn(actionClass, 'no-underline')}
            href={props.mergeRequest.web_url}
            target="_blank"
            rel="noreferrer"
            aria-label={t('forge.openOnProvider')}
            title={t('forge.openOnProvider')}
          >
            <span class="sr-only @xs:not-sr-only">{props.provider}</span>
            <ArrowUpRightFromSquare aria-hidden="true" width={14} height={14} />
          </a>
        )}
        {props.trailingActions}
      </div>
    ) : null,
  );
  return (
    <header
      aria-label={t('review.mergeRequestSummary')}
      class="@container min-w-0"
    >
      <MergeRequestTitle
        mergeRequest={props.mergeRequest}
        isMerging={props.isMerging}
        beforeTitle={
          props.provider === 'GitHub' && (
            <div class="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <div class="flex min-w-0 max-w-full items-center gap-2 text-fg-muted text-xs">
                {props.projectPath}
                <span class="shrink-0 rounded-md border border-border-default px-1.5 py-0.5 font-medium font-mono text-fg-muted">
                  #{props.mergeRequest.iid}
                </span>
              </div>
              {toolbar()}
            </div>
          )
        }
        afterBranches={props.provider === 'GitLab' && toolbar()}
        branches={
          <div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
            <div class="flex min-w-0 max-w-full items-center gap-1.5 rounded-lg border border-border-default bg-canvas-default/75 p-1 @md:ps-2 text-fg-muted">
              <CodeFork
                aria-hidden="true"
                width={15}
                height={15}
                className="@md:block hidden shrink-0"
              />
              <For each={[`source-${props.mergeRequest.source_branch}`]}>
                {() => (
                  <CopyControl
                    branch="source"
                    value={props.mergeRequest.source_branch}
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
              <For each={[`target-${props.mergeRequest.target_branch}`]}>
                {() => (
                  <CopyControl
                    branch="target"
                    value={props.mergeRequest.target_branch}
                    label={t('review.copyTargetBranch')}
                  />
                )}
              </For>
            </div>
            {props.branchActions}
            {props.jira?.branchIssues.map(({ key, url }) => (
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
            {props.mergeRequest.state === 'opened' &&
              !props.isMerging &&
              mergeLabel() && (
                <span
                  class={cn(
                    'inline-flex max-w-full items-center gap-1.5 rounded-full bg-current/10 px-2 py-1 font-medium text-xs',
                    blocked()
                      ? 'text-[var(--color-danger-fg)]'
                      : props.mergeRequest.merge_status === 'can_be_merged'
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
                  {mergeLabel()}
                </span>
              )}
          </div>
        }
      >
        {props.jira?.titleParts.map(({ text, key, url }) =>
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
        ) ?? props.mergeRequest.title}
      </MergeRequestTitle>

      <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-3 pb-1">
        <div class="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-1.5 text-fg-muted text-xs">
          <div class="flex min-w-0 items-center gap-2">
            <Show when={author()}>
              {(name) => (
                <GitlabAvatar
                  className="size-5 shrink-0 rounded-md object-cover"
                  avatarUrl={props.mergeRequest.author?.avatar_url}
                  name={name()}
                />
              )}
            </Show>
            <div class="min-w-0">
              <Show when={author()}>
                {(name) => (
                  <GitlabUserPopover
                    className="font-medium text-fg-default [overflow-wrap:anywhere]"
                    user={props.mergeRequest.author}
                  >
                    {name()}
                  </GitlabUserPopover>
                )}
              </Show>
              {props.mergeRequest.created_at && (
                <div>
                  {t('review.created')}{' '}
                  <Timestamp value={props.mergeRequest.created_at} />
                </div>
              )}
            </div>
          </div>
          {Boolean(assignees()?.length) && (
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
                  {assignees()?.length === 1
                    ? t('review.assignee')
                    : t('review.assignees')}
                </span>
                <span class="font-medium text-fg-default [overflow-wrap:anywhere]">
                  {assignees()?.map((user, index) => (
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
          {props.diffStats}
        </div>
        {props.provider === 'GitHub' && props.reactions}
      </div>
    </header>
  );
};
