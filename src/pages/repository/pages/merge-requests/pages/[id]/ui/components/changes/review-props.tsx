import type { GitLabDiscussionDC } from '@/shared/api/gitlab';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message';
import type { CodeReviewProps } from '@/widgets/code-review';
import type { MergeRequestDetailVM } from '../../../model/merge-request-detail';
import { DiffVersionPicker } from './diff-version-picker';

const emptyDiscussions: GitLabDiscussionDC[] = [];

export const getGitlabReviewProps = (
  model: MergeRequestDetailVM,
): CodeReviewProps => {
  const page = model.parentViewModel;
  const info = page.mrInfo;
  const detail = info.detailView;
  if (!detail) return {};

  const review = info.reviewedFiles;
  const repository = page.parentViewModel;
  const {
    mergeRequest,
    changes,
    changesError,
    diffRevision,
    diffVersions,
    isPreparingDiffs,
    selectedDiffVersionId,
    headRef,
    baseRef,
    discussions,
  } = detail;
  const projectLoadError = !page.project && repository.errorMessage;
  const preparing = isPreparingDiffs || (!page.project && repository.isLoading);
  const treeData = { changes, discussions: discussions ?? emptyDiscussions };

  return {
    revision: diffRevision,
    navigation: model.fileNavigation,
    onSelectFile: model.selectEditorFile,
    treeData,
    fileReview: {
      store: review,
      head: headRef ?? '',
      base: baseRef ?? null,
      autoReview: model.autoReview,
    },
    status: (
      <>
        {diffVersions.length > 1 && (
          <div className="mr-editor-versions">
            <DiffVersionPicker
              versions={diffVersions}
              selectedVersionId={selectedDiffVersionId}
              onSelectVersion={info.selectDiffVersion}
            />
          </div>
        )}
        {(changesError || projectLoadError) && (
          <StatusMessage error>
            {changesError || projectLoadError}
          </StatusMessage>
        )}
        {review.error && (
          <StatusMessage error>
            {review.error.path} {t('review.couldNotSaveViewedStatus')}{' '}
            {review.error.message}
          </StatusMessage>
        )}
        {preparing && (
          <StatusMessage>{t('review.preparingDiff')}</StatusMessage>
        )}
      </>
    ),
    diff:
      !preparing && (changes.length > 0 || (!changesError && !projectLoadError))
        ? {
            ...treeData,
            markdownScope: model.markdownScope,
            canComment: detail.canCommentOnDiff,
            isSubmittingComment: info.isSubmittingDiffComment,
            submitCommentError: info.submitDiffCommentError,
            onAddComment: info.submitDiffComment,
            onClearSubmitError: info.clearSubmitDiffCommentError,
            mergeRequestIid: mergeRequest.iid,
            headBranch: mergeRequest.source_branch ?? null,
            headRef: headRef ?? null,
            baseRef: baseRef ?? null,
            loadFileContent: info.loadDiffFileContent,
            loadFileImage: info.gitDiff.loadFileImage,
            onResolveThread: info.resolveDiscussion,
            resolvingDiscussionId: info.resolvingDiscussionId,
            onReplyThread: info.replyToDiscussion,
            replyingDiscussionId: info.replyingDiscussionId || null,
            replyErrorDiscussionId: info.replyDiscussionErrorKey || null,
            replyError: info.replyDiscussionError || null,
            onClearReplyError: info.clearReplyDiscussionError,
            ...model.noteActions,
          }
        : undefined,
  };
};
