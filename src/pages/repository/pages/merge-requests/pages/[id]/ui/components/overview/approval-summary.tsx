import type { MergeRequestApprovalView } from '@/shared/lib/gitlab/merge-request-approval-view';
import { t } from '@/shared/lib/i18n';
import type { MrMetadataEditor } from '../../../model/metadata/editor';
import { ApprovalHelp } from './approval-help/approval-help';
export const ApprovalSummary = (_props: {
  approvals: MergeRequestApprovalView;
  metadata: MrMetadataEditor;
  showHelp: boolean;
}) => {
  return (
    <>
      {(() => {
        if (!_props.approvals.approvals_available) {
          return (
            <p class="text-fg-muted text-sm">
              {t('review.approvalsAreUnavailableOnThisGitlabServer')}
            </p>
          );
        }
        const required = _props.approvals.approvals_required;
        const approvedCount = _props.approvals.approved_by.length;
        if (required === 0)
          return (
            <p class="text-fg-muted text-sm">
              {t('review.noApprovalsRequired')}
            </p>
          );
        if (required === null)
          return (
            <p class="text-fg-muted text-sm">
              {approvedCount ? (
                <>
                  {t('review.approvalsReceived')}{' '}
                  <strong>{approvedCount}</strong>
                </>
              ) : (
                t('review.noApprovalsYet')
              )}
            </p>
          );
        const completed = Math.max(
          0,
          Math.min(
            required,
            _props.approvals.approvals_left === null
              ? approvedCount
              : required - _props.approvals.approvals_left,
          ),
        );
        return (
          <ApprovalHelp
            model={_props.metadata}
            enabled={_props.showHelp && completed < required}
            progress={
              <progress
                class="mr-review-progress"
                aria-label={t('review.requiredApprovals')}
                data-complete={completed === required}
                max={required}
                value={completed}
              />
            }
          >
            <span>
              {t('review.approvals2')}{' '}
              <strong class="font-semibold text-fg-default tabular-nums">
                {t('review.approvalProgress', {
                  approved: completed,
                  required,
                })}
              </strong>
            </span>
          </ApprovalHelp>
        );
      })()}
    </>
  );
};
