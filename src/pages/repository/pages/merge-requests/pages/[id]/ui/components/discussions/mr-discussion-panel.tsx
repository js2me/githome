import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { draftNoteActions } from '../../../model/discussions/drafts/actions';
import { MergeRequestDetailVM } from '../../../model/merge-request-detail';
import { MergeRequestCommentForm } from './merge-request-comment-form';
import { MergeRequestDiscussions } from './merge-request-discussions';
export const MrDiscussionPanel = () => {
  const model = useViewModel(MergeRequestDetailVM);
  const draftReview = draftNoteActions(model.parentViewModel.mrInfo);

  return (
    <div
      ref={(element) => bindElement(element, () => model.discussionPanel)}
      class="grid min-w-0 gap-4"
    >
      {model.parentViewModel.mrInfo.discussionsUnavailable ? (
        <StatusMessage>{t('connection.discussionsNotCached')}</StatusMessage>
      ) : model.parentViewModel.mrInfo.mergeRequestDiscussions === null ? (
        <StatusMessage>{t('common.loading')}</StatusMessage>
      ) : model.visibleActivityDiscussions.length ? (
        <MergeRequestDiscussions
          draftReview={draftReview}
          replyDraft={model.commentDrafts.reply}
          markdownScope={model.markdownScope}
          mergeRequestUrl={
            model.parentViewModel.mrInfo.mergeRequestDetail?.web_url
          }
          getNoteVersionHint={model.getNoteVersionHint}
          discussions={model.visibleActivityDiscussions}
          scrollTarget={model.discussionScrollTarget}
          getDiffContext={(position) =>
            model.discussionDiffs.forPosition(position)
          }
          onOpenFile={model.openDiscussionFile}
          onResolveDiscussion={model.parentViewModel.mrInfo.resolveDiscussion}
          resolvingDiscussionId={
            model.parentViewModel.mrInfo.resolvingDiscussionId
          }
          onReplyDiscussion={
            model.parentViewModel.project ? model.replyToDiscussion : undefined
          }
          replyingDiscussionId={
            model.parentViewModel.mrInfo.replyingDiscussionId
          }
          replyErrorDiscussionId={
            model.parentViewModel.mrInfo.replyDiscussionErrorKey
          }
          replyError={model.parentViewModel.mrInfo.replyDiscussionError || null}
          onClearReplyError={
            model.parentViewModel.mrInfo.clearReplyDiscussionError
          }
          {...model.noteActions}
        />
      ) : (
        <p class="mr-pane-message">{t('workbench.noDiscussion')}</p>
      )}
      <MergeRequestCommentForm
        draftReview={draftReview}
        draft={model.commentDrafts}
        projectId={model.markdownScope.projectId}
        canComment={
          Boolean(model.parentViewModel.project) &&
          model.parentViewModel.mrInfo.detailView?.mergeRequest.state ===
            'opened'
        }
        isSubmitting={model.parentViewModel.mrInfo.isSubmittingMrComment}
        submitError={model.parentViewModel.mrInfo.submitMrCommentError}
        onSubmit={model.parentViewModel.mrInfo.submitMrComment}
        onClearSubmitError={
          model.parentViewModel.mrInfo.clearSubmitMrCommentError
        }
      />
    </div>
  );
};
