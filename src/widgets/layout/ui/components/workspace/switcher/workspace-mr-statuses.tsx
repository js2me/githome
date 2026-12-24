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
export function WorkspaceMrStatuses(_props: {
  status?: MergeRequestStatus;
  review?: WorkspaceReview;
  compact?: boolean;
}) {
  return (
    <>
      {(() => {
        const badges = getBadges(_props);
        return (
          <span class="workspace-tree-statuses flex shrink-0 items-center gap-1.5 empty:hidden">
            {badges.map(({ Icon, label, color, slot }) => (
              <span
                data-status={slot}
                title={label}
                class={cn('inline-flex', color)}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                <span class="sr-only">{label}</span>
              </span>
            ))}
          </span>
        );
      })()}
    </>
  );
}

function getBadges(_props: Parameters<typeof WorkspaceMrStatuses>[0]) {
  const positive = 'text-green-700 dark:text-green-300';
  const attention = 'text-amber-700 dark:text-amber-300';
  const badges = [];
  if (_props.status?.state === 'merged') {
    badges.push({
      slot: 'state',
      Icon: CodeMerge,
      label: t('review.merged'),
      color: 'text-brand',
    });
  } else if (_props.status?.state === 'closed') {
    badges.push({
      slot: 'state',
      Icon: CodePullRequestXmark,
      label: t('review.closed'),
      color: 'text-fg-muted',
    });
  } else if (_props.status?.draft ?? _props.status?.work_in_progress) {
    badges.push({
      slot: 'state',
      Icon: CircleDashed,
      label: t('review.draft'),
      color: 'text-fg-muted',
    });
  }
  const changesRequested =
    _props.status?.detailed_merge_status === 'requested_changes';
  if (changesRequested) {
    badges.push({
      slot: 'changes',
      Icon: Pencil,
      label: t('review.changesRequested'),
      color: attention,
    });
  }
  const { approval, discussions } = _props.review ?? {};
  if (
    approval &&
    (!_props.compact || approval.approved || approval.count > 0)
  ) {
    const approved = approval.approved && !changesRequested;
    badges.push({
      slot: 'approval',
      Icon: approved ? CodePullRequestCheck : CodePullRequest,
      label: approved
        ? t('review.mergeRequestApprovedApprovals', {
            v1: approval.count,
          })
        : `${t('review.approvals')} ${approval.count}`,
      color: approved ? positive : 'text-fg-muted',
    });
  }
  if (discussions && discussions.total > 0) {
    const resolved = discussions.resolved === discussions.total;
    badges.push({
      slot: 'discussions',
      Icon: resolved ? CircleCheck : CommentDot,
      label: t('review.resolvedDiscussionsOf', {
        v1: discussions.resolved,
        v2: discussions.total,
      }),
      color: resolved ? positive : attention,
    });
  }
  return badges;
}
