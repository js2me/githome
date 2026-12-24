import type {
  GitLabMergeRequestApprovalSummary,
  GitLabMergeRequestDiscussionSummary,
} from '@/shared/api/gitlab';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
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
export const ReviewStatuses = function ReviewStatuses(_props: {
  review?: 'requested' | 'waiting';
  approval?: GitLabMergeRequestApprovalSummary;
  discussions?: GitLabMergeRequestDiscussionSummary;
}) {
  const resolved = derived(
    () =>
      _props.discussions &&
      _props.discussions.resolved === _props.discussions.total,
  );
  return (
    <>
      {_props.review === 'requested' ? (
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
      ) : _props.review === 'waiting' && !_props.approval?.approved ? (
        <span
          class={cn(badgeClass, 'border-[var(--glass-border)] text-fg-muted')}
        >
          {t('review.awaitingReview')}
        </span>
      ) : null}
      {_props.approval &&
        (_props.approval.approved && _props.review !== 'requested' ? (
          <span
            class={cn(badgeClass, positiveClass)}
            title={t('review.mergeRequestApprovedApprovals', {
              v1: _props.approval.count,
            })}
          >
            <CodePullRequestCheck width={14} height={14} aria-hidden="true" />
            {t('review.approved')} <span aria-hidden="true">·</span>{' '}
            {_props.approval.count}
          </span>
        ) : (
          <span
            class="inline-flex items-center gap-1 text-fg-muted text-xs"
            title={t('review.numberOfApprovalsReceived')}
          >
            <CodePullRequestCheck width={14} height={14} aria-hidden="true" />
            {t('review.approvals')} {_props.approval.count}
          </span>
        ))}
      {_props.discussions && _props.discussions.total > 0 && (
        <span
          class={cn(
            badgeClass,
            resolved.value
              ? positiveClass
              : 'border-brand/25 bg-brand-tint text-brand-ink',
          )}
          title={t('review.resolvedDiscussionsOf', {
            v1: _props.discussions.resolved,
            v2: _props.discussions.total,
          })}
        >
          {resolved.value ? (
            <CircleCheck width={14} height={14} aria-hidden="true" />
          ) : (
            <CommentDot width={14} height={14} aria-hidden="true" />
          )}
          {resolved.value
            ? t('review.discussionsResolved', {
                resolved: _props.discussions.resolved,
                total: _props.discussions.total,
              })
            : t('review.discussionsUnresolved', {
                count: _props.discussions.total - _props.discussions.resolved,
              })}
        </span>
      )}
    </>
  );
};
