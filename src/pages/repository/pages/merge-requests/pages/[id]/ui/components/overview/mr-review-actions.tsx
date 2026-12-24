import { type MessageKey, t } from '@/shared/lib/i18n';
import {
  ArrowUturnCcwLeft,
  Check,
  PencilToLine,
} from '@/shared/lib/solid/icons';
import { ReviewPanel } from '@/widgets/request-review/ui/components/review/review-panel';
import type { MergeRequestDetailVM } from '../../../model/merge-request-detail';
import type { MrReviewAction } from '../../../model/mr-info';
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
} satisfies Record<
  MrReviewAction,
  {
    idle: MessageKey;
    busy: MessageKey;
  }
>;
export const MrReviewActions = ({ model }: { model: MergeRequestDetailVM }) => {
  return (
    <>
      {(() => {
        const detail = model.parentViewModel.mrInfo.detailView;
        if (!detail) return null;
        const { mergeRequest, approvals } = detail;
        const isOpenForReview =
          mergeRequest.state === 'opened' &&
          !(mergeRequest.draft ?? mergeRequest.work_in_progress);
        const reviewActionInProgress =
          model.parentViewModel.mrInfo.actionInProgress;
        const isBusy = reviewActionInProgress !== null;
        const actionDisabled = (retracting = false) =>
          isBusy ||
          (!retracting && !model.parentViewModel.mrInfo.canReviewCurrentHead);
        const userApproved = approvals?.current_user_approved;
        const userRequestedChanges = approvals?.current_user_requested_changes;
        const approvalAction = userApproved ? 'unapprove' : 'approve';
        const changesAction = userRequestedChanges
          ? 'cancelRequestChanges'
          : 'requestChanges';
        const actionLabel = (action: MrReviewAction) => {
          const labels = actionLabels[action];
          return t(
            reviewActionInProgress === action ? labels.busy : labels.idle,
          );
        };
        const approvalLabel = actionLabel(approvalAction);
        const changesLabel = actionLabel(changesAction);
        const ApprovalIcon = userApproved ? ArrowUturnCcwLeft : Check;
        const ChangesIcon = userRequestedChanges
          ? ArrowUturnCcwLeft
          : PencilToLine;
        const changesRequested =
          mergeRequest.detailed_merge_status === 'requested_changes' ||
          userRequestedChanges ||
          approvals?.reviewers.some(
            ({ state }) => state === 'requested_changes',
          );
        const approvalsRequired = approvals?.approvals_required ?? 0;
        const approvalsLeft =
          approvals?.approvals_left ??
          approvalsRequired - (approvals?.approved_by.length ?? 0);
        const tone = reviewTone(
          Boolean(changesRequested),
          approvalsRequired,
          approvalsLeft,
        );
        return (
          <ReviewPanel
            tone={tone}
            summary={
              approvals && (
                <ApprovalSummary
                  approvals={approvals}
                  metadata={model.metadata}
                  showHelp={mergeRequest.state === 'opened'}
                />
              )
            }
            actions={
              isOpenForReview &&
              approvals && (
                <div
                  class="mr-review-actions"
                  role="group"
                  aria-label={t('review.reviewActions')}
                  aria-busy={isBusy}
                >
                  {(userApproved || approvals.current_user_can_approve) && (
                    <button
                      type="button"
                      class="mr-review-button"
                      title={approvalLabel}
                      data-primary={!userApproved || undefined}
                      disabled={actionDisabled(userApproved)}
                      onClick={
                        userApproved
                          ? model.parentViewModel.mrInfo.unapprove
                          : model.parentViewModel.mrInfo.approve
                      }
                    >
                      <ApprovalIcon
                        className="size-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span class="truncate">{approvalLabel}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    class="mr-review-button"
                    title={changesLabel}
                    disabled={actionDisabled(userRequestedChanges)}
                    onClick={
                      userRequestedChanges
                        ? model.parentViewModel.mrInfo.cancelRequestChanges
                        : model.parentViewModel.mrInfo.requestChanges
                    }
                  >
                    <ChangesIcon
                      className="size-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span class="truncate">{changesLabel}</span>
                  </button>
                </div>
              )
            }
            error={
              isOpenForReview
                ? model.parentViewModel.mrInfo.reviewActionError
                : null
            }
            people={
              <ReviewPeople metadata={model.metadata} approvals={approvals} />
            }
          />
        );
      })()}
    </>
  );
};

function reviewTone(
  changesRequested: boolean,
  approvalsRequired: number,
  approvalsLeft: number,
) {
  return changesRequested
    ? 'changes'
    : approvalsRequired > 0
      ? approvalsLeft > 0
        ? 'pending'
        : 'success'
      : undefined;
}
