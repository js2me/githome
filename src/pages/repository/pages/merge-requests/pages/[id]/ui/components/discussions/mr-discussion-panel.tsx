import { t } from '@/shared/lib/i18n';
import { bindElement, derived } from '@/shared/lib/solid/dom';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { MergeRequestDetailVM } from '../../../model/merge-request-detail';
import { MergeRequestCommentForm } from './merge-request-comment-form';
import { MergeRequestDiscussions } from './merge-request-discussions';
export const MrDiscussionPanel = ({
  model,
}: {
  model: MergeRequestDetailVM;
}) => {
  const info = derived(() => model.parentViewModel.mrInfo);
  return (
    <div
      ref={(element) => bindElement(element, () => model.discussionPanel)}
      class="grid min-w-0 gap-4"
    >
      {info.value.discussionsUnavailable ? (
        <StatusMessage>{t('connection.discussionsNotCached')}</StatusMessage>
      ) : info.value.mergeRequestDiscussions === null ? (
        <StatusMessage>{t('common.loading')}</StatusMessage>
      ) : model.visibleActivityDiscussions.length ? (
        <MergeRequestDiscussions
          markdownScope={model.markdownScope}
          mergeRequestUrl={info.value.mergeRequestDetail?.web_url}
          getNoteVersionHint={model.getNoteVersionHint}
          discussions={model.visibleActivityDiscussions}
          scrollTarget={model.discussionScrollTarget}
          getDiffContext={(position) =>
            model.discussionDiffs.forPosition(position)
          }
          onOpenFile={model.openDiscussionFile}
          onResolveDiscussion={info.value.resolveDiscussion}
          resolvingDiscussionId={info.value.resolvingDiscussionId}
          onReplyDiscussion={
            model.parentViewModel.project ? model.replyToDiscussion : undefined
          }
          replyingDiscussionId={info.value.replyingDiscussionId}
          replyErrorDiscussionId={info.value.replyDiscussionErrorKey}
          replyError={info.value.replyDiscussionError || null}
          onClearReplyError={info.value.clearReplyDiscussionError}
          {...model.noteActions}
        />
      ) : (
        <p class="mr-pane-message">{t('workbench.noDiscussion')}</p>
      )}
      <MergeRequestCommentForm
        draft={model.reviewSession}
        projectId={model.markdownScope.projectId}
        canComment={
          Boolean(model.parentViewModel.project) &&
          info.value.detailView?.mergeRequest.state === 'opened'
        }
        isSubmitting={info.value.isSubmittingMrComment}
        submitError={info.value.submitMrCommentError}
        onSubmit={info.value.submitMrComment}
        onClearSubmitError={info.value.clearSubmitMrCommentError}
      />
    </div>
  );
};
