import { withViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { DiscussionActions } from '@/shared/ui/discussion-actions/model/context';
import { SuggestionActions } from '@/shared/ui/review-suggestion-link/model/context';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { MergeRequestDetailVM } from '../../model/merge-request-detail';
import { PushComparisonDialog } from './changes/push-comparison-dialog';
import { DiscussionIssueDialog } from './discussions/follow-up/dialog';
import { ReviewDraftDialog } from './draft-review/dialog';
import { MrOverviewWorkspace } from './overview/workspace/mr-overview-workspace';
import { SuggestionDialog } from './suggestions/dialog';
export const MergeRequestDetail = withViewModel(
  MergeRequestDetailVM,
  ({ model }) => {
    const { draftReview } = model.parentViewModel.mrInfo;
    return (
      <>
        <SuggestionActions.Provider value={model.suggestions.noteAction}>
          <DiscussionActions.Provider value={model.followUp.menu}>
            <MrOverviewWorkspace />
            <PushComparisonDialog />
          </DiscussionActions.Provider>
        </SuggestionActions.Provider>
        {model.followUp.selected && <DiscussionIssueDialog />}
        {model.suggestions.openedFor !== undefined && <SuggestionDialog />}
        {draftReview.opened && <ReviewDraftDialog />}
        {draftReview.justAdded && !draftReview.opened && (
          <div
            class="glass-overlay fixed bottom-[calc(14px+var(--workbench-footer-height))] left-1/2 z-50 flex w-max max-w-[calc(100vw-28px)] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-lg p-2 text-center text-sm shadow-lg"
            role="status"
          >
            <span class="px-2">{t('draftReview.added')}</span>
            <button
              type="button"
              class="gh-btn gh-btn-sm"
              onClick={draftReview.open}
              disabled={draftReview.saving}
            >
              {t('draftReview.open')}
            </button>
          </div>
        )}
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
