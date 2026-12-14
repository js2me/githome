import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { MergeRequestDetailVM } from '../../../model/merge-request-detail';
import { MergeRequestCommentForm } from './merge-request-comment-form';
import { MergeRequestDiscussions } from './merge-request-discussions';

export const MrDiscussionPanel = observer(
  ({ model }: { model: MergeRequestDetailVM }) => {
    const info = model.parentViewModel.mrInfo;
    const { markdownScope, visibleActivityDiscussions } = model;
    return (
      <div ref={model.discussionPanel} className="grid min-w-0 gap-4">
        {info.discussionsUnavailable ? (
          <StatusMessage>{t('connection.discussionsNotCached')}</StatusMessage>
        ) : info.mergeRequestDiscussions === null ? (
          <StatusMessage>{t('common.loading')}</StatusMessage>
        ) : visibleActivityDiscussions.length ? (
          <MergeRequestDiscussions
            markdownScope={markdownScope}
            mergeRequestUrl={info.mergeRequestDetail?.web_url}
            getNoteVersionHint={model.getNoteVersionHint}
            discussions={visibleActivityDiscussions}
            scrollTarget={model.discussionScrollTarget}
            getDiffContext={(position) =>
              model.discussionDiffs.forPosition(position)
            }
            onOpenFile={model.openDiscussionFile}
            onResolveDiscussion={info.resolveDiscussion}
            resolvingDiscussionId={info.resolvingDiscussionId}
            onReplyDiscussion={
              model.parentViewModel.project
                ? model.replyToDiscussion
                : undefined
            }
            replyingDiscussionId={info.replyingDiscussionId}
            replyErrorDiscussionId={info.replyDiscussionErrorKey}
            replyError={info.replyDiscussionError || null}
            onClearReplyError={info.clearReplyDiscussionError}
            {...model.noteActions}
          />
        ) : (
          <p className="mr-pane-message">{t('workbench.noDiscussion')}</p>
        )}
        <MergeRequestCommentForm
          draft={model.reviewSession}
          projectId={markdownScope.projectId}
          canComment={
            Boolean(model.parentViewModel.project) &&
            info.detailView?.mergeRequest.state === 'opened'
          }
          isSubmitting={info.isSubmittingMrComment}
          submitError={info.submitMrCommentError}
          onSubmit={info.submitMrComment}
          onClearSubmitError={info.clearSubmitMrCommentError}
        />
      </div>
    );
  },
);
