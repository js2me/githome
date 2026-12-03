import { withViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { MergeRequestDetailVM } from '../../model/merge-request-detail';
import { MrOverviewWorkspace } from './overview/workspace/mr-overview-workspace';

export const MergeRequestDetail = withViewModel(
  MergeRequestDetailVM,
  ({ model }) => {
    const { mrInfo: info } = model.parentViewModel;
    const { merge } = model;

    return (
      <>
        <MrOverviewWorkspace model={model} />
        <div className="px-3 text-fg-muted text-sm empty:hidden" role="status">
          {info.detailView?.mergeRequest.state === 'opened' &&
            !merge.isMerging &&
            !merge.completionError &&
            merge.result &&
            t(
              merge.result === 'sent'
                ? 'review.mergeSentToGitLab'
                : 'review.autoMergeCancelled',
            )}
        </div>
        {merge.completionError && (
          <StatusMessage error>{merge.completionError}</StatusMessage>
        )}
        {info.lifecycleActionError && (
          <StatusMessage error>{info.lifecycleActionError}</StatusMessage>
        )}
        {info.resolveDiscussionError && (
          <StatusMessage error>{info.resolveDiscussionError}</StatusMessage>
        )}
      </>
    );
  },
);
