import type {
  GitLabMergeRequestApprovalSummary,
  GitLabMergeRequestDiscussionSummary,
} from '@/shared/api/gitlab';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import {
  CircleCheck,
  CodePullRequestCheck,
  CommentDot,
  Pencil,
} from '@/shared/lib/solid/icons';

const badgeClass =
  'inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 text-[11px] leading-none font-semibold tabular-nums';
const positiveClass =
  'border-green-700/20 bg-green-100/55 text-green-800 dark:border-green-300/25 dark:bg-green-900/35 dark:text-green-300';
export const ReviewStatuses = function ReviewStatuses(props: {
  review?: 'requested' | 'waiting';
  approval?: GitLabMergeRequestApprovalSummary;
  discussions?: GitLabMergeRequestDiscussionSummary;
}) {
  const resolved = () =>
    props.discussions && props.discussions.resolved === props.discussions.total;
  return (
    <>
      {props.review === 'requested' ? (
        <span
          class={cn(
            badgeClass,
            'border-red-700/20 bg-red-100/55 text-red-800 dark:border-red-300/25 dark:bg-red-950/35 dark:text-red-300',
          )}
          title={t('review.aReviewerRequestedChanges')}
        >
          <Pencil width={13} height={13} aria-hidden="true" />{' '}
          {t('review.changesRequested')}
        </span>
      ) : props.review === 'waiting' && !props.approval?.approved ? (
        <span
          class={cn(badgeClass, 'border-[var(--glass-border)] text-fg-muted')}
        >
          {t('review.awaitingReview')}
        </span>
      ) : null}
      {props.approval &&
        (props.approval.approved && props.review !== 'requested' ? (
          <span
            class={cn(badgeClass, positiveClass)}
            title={t('review.mergeRequestApprovedApprovals', {
              v1: props.approval.count,
            })}
          >
            <CodePullRequestCheck width={14} height={14} aria-hidden="true" />
            {t('review.approved')} <span aria-hidden="true">·</span>{' '}
            {props.approval.count}
          </span>
        ) : (
          <span
            class="inline-flex items-center gap-1 text-fg-muted text-xs"
            title={t('review.numberOfApprovalsReceived')}
          >
            <CodePullRequestCheck width={14} height={14} aria-hidden="true" />
            {t('review.approvals')} {props.approval.count}
          </span>
        ))}
      {props.discussions && props.discussions.total > 0 && (
        <span
          class={cn(
            badgeClass,
            resolved()
              ? positiveClass
              : 'border-brand/25 bg-brand-tint text-brand-ink',
          )}
          title={t('review.resolvedDiscussionsOf', {
            v1: props.discussions.resolved,
            v2: props.discussions.total,
          })}
        >
          {resolved() ? (
            <CircleCheck width={14} height={14} aria-hidden="true" />
          ) : (
            <CommentDot width={14} height={14} aria-hidden="true" />
          )}
          {resolved()
            ? t('review.discussionsResolved', {
                resolved: props.discussions.resolved,
                total: props.discussions.total,
              })
            : t('review.discussionsUnresolved', {
                count: props.discussions.total - props.discussions.resolved,
              })}
        </span>
      )}
    </>
  );
};
