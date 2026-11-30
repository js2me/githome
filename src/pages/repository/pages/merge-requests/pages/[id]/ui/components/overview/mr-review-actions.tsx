import {
  ArrowUturnCcwLeft,
  Check,
  Clock,
  CodePullRequestCheck,
  PencilToLine,
} from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { useId } from 'react';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message';
import type { MergeRequestDetailVM } from '../../../model/merge-request-detail';
import type { MrReviewAction } from '../../../model/mr-info';
import './mr-review-actions.css';
import { ApprovalSummary } from './approval-summary';
import { ReviewPeople } from './metadata/review-people';

const actionLabels = {
  approve: {
    idle: 'review.approve',
    busy: 'review.approving',
  },
  unapprove: {
    idle: 'review.revokeApproval',
    busy: 'review.revoking',
  },
  requestChanges: {
    idle: 'review.requestChanges',
    busy: 'review.submitting',
  },
  cancelRequestChanges: {
    idle: 'review.withdrawChangeRequest',
    busy: 'review.revoking',
  },
} satisfies Record<MrReviewAction, { idle: MessageKey; busy: MessageKey }>;

export const MrReviewActions = observer(
  ({ model }: { model: MergeRequestDetailVM }) => {
    const titleId = useId();
    const info = model.parentViewModel.mrInfo;
    const detail = info.detailView;
    if (!detail) return null;
    const { mergeRequest, approvals } = detail;
    const isOpenForReview =
      mergeRequest.state === 'opened' &&
      !(mergeRequest.draft ?? mergeRequest.work_in_progress);
    const reviewActionInProgress = info.actionInProgress;

    const isBusy = reviewActionInProgress !== null;
    const userApproved = approvals?.current_user_approved;
    const userRequestedChanges = approvals?.current_user_requested_changes;
    const approvalAction = userApproved ? 'unapprove' : 'approve';
    const changesAction = userRequestedChanges
      ? 'cancelRequestChanges'
      : 'requestChanges';
    const ApprovalIcon = userApproved ? ArrowUturnCcwLeft : Check;
    const ChangesIcon = userRequestedChanges ? ArrowUturnCcwLeft : PencilToLine;
    const changesRequested =
      mergeRequest.detailed_merge_status === 'requested_changes' ||
      userRequestedChanges ||
      approvals?.reviewers.some(({ state }) => state === 'requested_changes');
    const approvalsRequired = approvals?.approvals_required ?? 0;
    const approvalsLeft =
      approvals?.approvals_left ??
      approvalsRequired - (approvals?.approved_by.length ?? 0);
    const status: {
      tone: string;
      label: MessageKey;
      Icon: typeof Check;
    } | null = changesRequested
      ? {
          tone: 'changes',
          label: 'review.changesRequested',
          Icon: PencilToLine,
        }
      : approvalsRequired > 0
        ? approvalsLeft > 0
          ? { tone: 'pending', label: 'review.awaitingApprovals', Icon: Clock }
          : { tone: 'success', label: 'review.approved', Icon: Check }
        : null;

    return (
      <section
        className="mr-review"
        data-tone={status?.tone}
        aria-labelledby={titleId}
      >
        <div className="mr-review-main">
          <div className="mr-review-heading">
            <span className="mr-review-icon" aria-hidden>
              <CodePullRequestCheck className="size-6" />
            </span>
            <div className="grid min-w-0 gap-2" aria-live="polite">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <h2
                  id={titleId}
                  className="font-semibold text-lg leading-tight"
                >
                  {t('review.review')}
                </h2>
                {status && (
                  <span className="mr-review-status" data-tone={status.tone}>
                    <status.Icon className="size-3.5 shrink-0" aria-hidden />
                    {t(status.label)}
                  </span>
                )}
              </div>
              {approvals && <ApprovalSummary approvals={approvals} />}
            </div>
          </div>

          {isOpenForReview && approvals && (
            <div
              className="mr-review-actions"
              role="group"
              aria-label={t('review.reviewActions')}
              aria-busy={isBusy}
            >
              {(userApproved || approvals.current_user_can_approve) && (
                <button
                  type="button"
                  className="mr-review-button"
                  data-primary={!userApproved || undefined}
                  disabled={isBusy}
                  onClick={userApproved ? info.unapprove : info.approve}
                >
                  <ApprovalIcon className="size-4 shrink-0" aria-hidden />
                  {t(
                    actionLabels[approvalAction][
                      reviewActionInProgress === approvalAction
                        ? 'busy'
                        : 'idle'
                    ],
                  )}
                </button>
              )}
              <button
                type="button"
                className="mr-review-button"
                disabled={isBusy}
                onClick={
                  userRequestedChanges
                    ? info.cancelRequestChanges
                    : info.requestChanges
                }
              >
                <ChangesIcon className="size-4 shrink-0" aria-hidden />
                {t(
                  actionLabels[changesAction][
                    reviewActionInProgress === changesAction ? 'busy' : 'idle'
                  ],
                )}
              </button>
            </div>
          )}
        </div>

        {isOpenForReview && info.reviewActionError && (
          <StatusMessage className="mx-4 mt-0 mb-4" error>
            {info.reviewActionError}
          </StatusMessage>
        )}

        <ReviewPeople metadata={model.metadata} approvals={approvals} />
      </section>
    );
  },
);
