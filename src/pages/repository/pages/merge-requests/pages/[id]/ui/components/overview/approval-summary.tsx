import { Match, Switch } from 'solid-js';
import type { MergeRequestApprovalView } from '@/shared/lib/gitlab/merge-request-approval-view';
import { t } from '@/shared/lib/i18n';
import type { MrMetadataEditor } from '../../../model/metadata/editor';
import { ApprovalHelp } from './approval-help/approval-help';
export const ApprovalSummary = (props: {
  approvals: MergeRequestApprovalView;
  metadata: MrMetadataEditor;
  showHelp: boolean;
}) => {
  const approved = () => props.approvals.approved_by.length;
  const required = () => props.approvals.approvals_required;
  return (
    <Switch>
      <Match when={!props.approvals.approvals_available}>
        <p class="text-fg-muted text-sm">
          {t('review.approvalsAreUnavailableOnThisGitlabServer')}
        </p>
      </Match>
      <Match when={required() === 0}>
        <p class="text-fg-muted text-sm">{t('review.noApprovalsRequired')}</p>
      </Match>
      <Match when={required() === null}>
        <p class="text-fg-muted text-sm">
          {approved() ? (
            <>
              {t('review.approvalsReceived')} <strong>{approved()}</strong>
            </>
          ) : (
            t('review.noApprovalsYet')
          )}
        </p>
      </Match>
      <Match keyed when={required()}>
        {(required) => {
          const completed = () => {
            const left = props.approvals.approvals_left;
            return Math.max(
              0,
              Math.min(required, left === null ? approved() : required - left),
            );
          };
          return (
            <ApprovalHelp
              model={props.metadata}
              enabled={props.showHelp && completed() < required}
              progress={
                <progress
                  class="mr-review-progress"
                  aria-label={t('review.requiredApprovals')}
                  data-complete={completed() === required}
                  max={required}
                  value={completed()}
                />
              }
            >
              <span>
                {t('review.approvals2')}{' '}
                <strong class="font-semibold text-fg-default tabular-nums">
                  {t('review.approvalProgress', {
                    approved: completed(),
                    required,
                  })}
                </strong>
              </span>
            </ApprovalHelp>
          );
        }}
      </Match>
    </Switch>
  );
};
