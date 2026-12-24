import { withViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { MergeRequestDetailVM } from '../../model/merge-request-detail';
import { MrOverviewWorkspace } from './overview/workspace/mr-overview-workspace';
export const MergeRequestDetail = withViewModel(
  MergeRequestDetailVM,
  ({ model }) => {
    return (
      <>
        <MrOverviewWorkspace model={model} />
        <div class="px-3 text-fg-muted text-sm empty:hidden" role="status">
          {model.parentViewModel.mrInfo.detailView?.mergeRequest.state ===
            'opened' &&
            !model.merge.isMerging &&
            !model.merge.completionError &&
            model.merge.result &&
            t(
              model.merge.result === 'sent'
                ? 'review.mergeSentToGitLab'
                : 'review.autoMergeCancelled',
            )}
        </div>
        {model.merge.completionError && (
          <StatusMessage error>{model.merge.completionError}</StatusMessage>
        )}
        {model.parentViewModel.mrInfo.lifecycleActionError && (
          <StatusMessage error>
            {model.parentViewModel.mrInfo.lifecycleActionError}
          </StatusMessage>
        )}
        {model.parentViewModel.mrInfo.resolveDiscussionError && (
          <StatusMessage error>
            {model.parentViewModel.mrInfo.resolveDiscussionError}
          </StatusMessage>
        )}
      </>
    );
  },
);
