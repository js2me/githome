import { For, Show } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import type { MergeRequestStatus } from '@/features/workspace-navigation/model/workspace-tab';
import type { WorkspaceReview } from '@/shared/api/gitlab/queries/merge-requests/review/workspace';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import {
  CircleCheck,
  CircleDashed,
  CodeMerge,
  CodePullRequest,
  CodePullRequestCheck,
  CodePullRequestXmark,
  CommentDot,
  Pencil,
} from '@/shared/lib/solid/icons';

const slots = ['state', 'changes', 'approval', 'discussions'] as const;
const positive = 'text-green-700 dark:text-green-300';
const attention = 'text-amber-700 dark:text-amber-300';
const stateBadges = {
  merged: { icon: CodeMerge, label: 'review.merged', color: 'text-brand' },
  closed: {
    icon: CodePullRequestXmark,
    label: 'review.closed',
    color: 'text-fg-muted',
  },
  draft: { icon: CircleDashed, label: 'review.draft', color: 'text-fg-muted' },
} as const;

function stateBadge(status?: MergeRequestStatus) {
  const state =
    status?.state === 'merged' || status?.state === 'closed'
      ? status.state
      : (status?.draft ?? status?.work_in_progress)
        ? 'draft'
        : undefined;
  if (!state) return;
  const { icon, color, label } = stateBadges[state];
  return { icon, color, label: t(label) };
}

export function WorkspaceMrStatuses(props: {
  status?: MergeRequestStatus;
  review?: WorkspaceReview;
  compact?: boolean;
}) {
  function badgeFor(slot: (typeof slots)[number]) {
    if (slot === 'state') return stateBadge(props.status);
    if (slot === 'discussions') {
      const discussions = props.review?.discussions;
      if (!discussions || discussions.total <= 0) return;
      const resolved = discussions.resolved === discussions.total;
      return {
        icon: resolved ? CircleCheck : CommentDot,
        label: t('review.resolvedDiscussionsOf', {
          v1: discussions.resolved,
          v2: discussions.total,
        }),
        color: resolved ? positive : attention,
      };
    }
    const requested =
      props.status?.detailed_merge_status === 'requested_changes';
    if (slot === 'changes') {
      if (requested)
        return {
          icon: Pencil,
          label: t('review.changesRequested'),
          color: attention,
        };
      return;
    }
    const approval = props.review?.approval;
    if (!approval || (props.compact && !approval.approved && !approval.count))
      return;
    const approved = approval.approved && !requested;
    return {
      icon: approved ? CodePullRequestCheck : CodePullRequest,
      label: approved
        ? t('review.mergeRequestApprovedApprovals', { v1: approval.count })
        : `${t('review.approvals')} ${approval.count}`,
      color: approved ? positive : 'text-fg-muted',
    };
  }
  return (
    <span class="workspace-tree-statuses flex shrink-0 items-center gap-1.5 empty:hidden">
      <For each={slots}>
        {(slot) => (
          <Show when={badgeFor(slot)}>
            {(badge) => (
              <span
                data-status={slot}
                title={badge().label}
                class={cn('inline-flex', badge().color)}
              >
                <Dynamic
                  component={badge().icon}
                  className="size-3.5"
                  aria-hidden="true"
                />
                <span class="sr-only">{badge().label}</span>
              </span>
            )}
          </Show>
        )}
      </For>
    </span>
  );
}
