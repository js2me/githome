import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { type MessageKey, t } from '@/shared/lib/i18n';
import {
  ArrowUturnCcwLeft,
  Check,
  PencilToLine,
} from '@/shared/lib/solid/icons';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog/ui';
import { ReviewPanel } from '@/widgets/request-review/ui/components/review/review-panel';
import { MergeRequestDetailVM } from '../../../model/merge-request-detail';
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
export const MrReviewActions = () => {
  const model = useViewModel(MergeRequestDetailVM);

  const info = model.parentViewModel.mrInfo;
  return (
    <>
      <Show when={info.detailView} keyed>
        {(detail) => {
          const { mergeRequest, approvals } = detail;
          const isOpenForReview =
            mergeRequest.state === 'opened' &&
            !(mergeRequest.draft ?? mergeRequest.work_in_progress);
          const drafts = info.draftReview;
          const isBusy = () =>
            info.actionInProgress !== null ||
            model.merge.isMerging ||
            drafts.saving ||
            drafts.loading;
          const dialogFor = (action: MrReviewAction) =>
            (action === 'approve' && drafts.notes.length > 0) ||
            (action === 'requestChanges' &&
              (!!approvals?.current_user_approved || drafts.notes.length > 0))
              ? 'dialog'
              : undefined;
          const userApproved = approvals?.current_user_approved;
          const userRequestedChanges =
            approvals?.current_user_requested_changes;
          const approvalAction = userApproved ? 'unapprove' : 'approve';
          const changesAction = userRequestedChanges
            ? 'cancelRequestChanges'
            : 'requestChanges';
          const actionLabel = (action: MrReviewAction) => {
            const labels = actionLabels[action];
            return t(
              info.actionInProgress === action ? labels.busy : labels.idle,
            );
          };
          const approvalLabel = () => actionLabel(approvalAction);
          const changesLabel = () => actionLabel(changesAction);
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
                    aria-busy={isBusy()}
                  >
                    {(userApproved || approvals.current_user_can_approve) && (
                      <button
                        type="button"
                        class="mr-review-button"
                        title={approvalLabel()}
                        data-primary={!userApproved || undefined}
                        data-review-action={approvalAction}
                        aria-haspopup={dialogFor(approvalAction)}
                        disabled={
                          isBusy() ||
                          (!userApproved && !info.canApproveCurrentHead)
                        }
                        onClick={
                          userApproved
                            ? info.unapprove
                            : () => void model.startReview('approve')
                        }
                      >
                        <ApprovalIcon
                          className="size-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span class="min-w-0 text-balance">
                          {approvalLabel()}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      class="mr-review-button"
                      title={changesLabel()}
                      data-review-action={changesAction}
                      aria-haspopup={dialogFor(changesAction)}
                      disabled={
                        isBusy() ||
                        (!userRequestedChanges &&
                          !info.canRequestCurrentChanges)
                      }
                      onClick={
                        userRequestedChanges
                          ? info.cancelRequestChanges
                          : () => void model.startReview('requestChanges')
                      }
                    >
                      <ChangesIcon
                        className="size-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span class="min-w-0 text-balance">{changesLabel()}</span>
                    </button>
                  </div>
                )
              }
              error={isOpenForReview ? info.reviewActionError : null}
              people={
                <>
                  <Show when={info.requiresLatestVersion}>
                    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-border-default border-t bg-canvas-subtle px-3 py-2 text-[13px]">
                      <p
                        class="min-w-0 flex-[1_1_14rem] text-fg-muted"
                        role="status"
                      >
                        {reviewVersionHint(
                          info.gitDiff.comparing,
                          mergeRequest.state,
                        )}
                      </p>
                      <button
                        type="button"
                        data-open-latest-version
                        class="gh-btn gh-btn-sm"
                        disabled={isBusy()}
                        onClick={() => model.selectVersion(null)}
                      >
                        {t('review.openLatestVersion')}
                      </button>
                    </div>
                  </Show>
                  <ReviewPeople
                    metadata={model.metadata}
                    approvals={approvals}
                  />
                </>
              }
            />
          );
        }}
      </Show>
      <Show when={model.replacingApproval} keyed>
        {(decision) => (
          <ConfirmDialog
            className="replace-approval"
            title={t('review.requestChanges')}
            confirmLabel={t('review.requestChanges')}
            blocked={!decision.current()}
            onCancel={model.cancelReviewChange}
            onConfirm={() => void model.replaceApproval()}
          >
            <p class="mb-2 font-medium">
              {model.markdownScope.projectPath} !
              {model.parentViewModel.mergeRequestIid}
              {' · '}
              <code>{decision.head.slice(0, 8)}</code>
            </p>
            <p>{t('draftReview.replaceApproval')}</p>
            {!decision.current() && (
              <p class="gh-error mt-2" role="alert">
                {t('draftReview.revisionChanged')}
              </p>
            )}
          </ConfirmDialog>
        )}
      </Show>
    </>
  );
};

function reviewVersionHint(comparing: boolean, state: string) {
  if (comparing) return t('reviewCompare.readOnly');
  return t(
    state === 'opened'
      ? 'review.latestVersionRequired'
      : 'discussion.olderDiff',
  );
}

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
