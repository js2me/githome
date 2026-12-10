import {
  type GitLabDiscussionDC,
  type GitLabMergeRequestDC,
  type GitLabProjectDC,
  gitlabApi,
} from '@/shared/api/gitlab';
import { mergeRequestDetailKey } from '@/shared/api/gitlab/queries/merge-requests/detail-key';
import {
  gitlabReviewHeadKey,
  loadLatestGitlabAiReview,
  readGitlabReviewDiscussions,
} from '@/shared/lib/ai/latest/gitlab';
import { createAiReviewPublisher } from '@/shared/lib/ai/latest/publish';
import { createAiReviewContext } from '@/shared/lib/ai/review-context';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { CodeReviewProps } from '@/widgets/code-review/model/props';
import { getDiffVersionHistory } from '../../../model/changes/diff-version-history';
import type { MergeRequestDetailVM } from '../../../model/merge-request-detail';

const emptyDiscussions: GitLabDiscussionDC[] = [];
const ignoreStaleComment = async () => false;

function getAiReviewLoaders(
  connection: GitLabConnection | null | undefined,
  project: GitLabProjectDC | null | undefined,
  iid: number,
  isLatestDiff: () => boolean,
) {
  if (!project || !connection) return {};
  return {
    loadLatestAiReview: (signal: AbortSignal) =>
      loadLatestGitlabAiReview(
        connection,
        project,
        iid,
        signal,
        createAiReviewPublisher(
          mergeRequestDetailKey(connection, project.id, iid),
          gitlabReviewHeadKey,
          () => !signal.aborted && isLatestDiff(),
        ),
      ),
    readAiDiscussions: (signal: AbortSignal) =>
      readGitlabReviewDiscussions(connection, project, iid, signal),
  };
}

function getAiCommentValidator(
  model: MergeRequestDetailVM,
  connection: GitLabConnection | null | undefined,
  project: GitLabProjectDC | null | undefined,
  mergeRequest: GitLabMergeRequestDC,
) {
  const page = model.parentViewModel;
  const info = page.mrInfo;
  if (!project || !connection || info.selectedDiffVersionId !== null) return;
  const reviewHeadKey = gitlabReviewHeadKey(mergeRequest);
  return async (signal: AbortSignal) => {
    const isCurrent = () => {
      const currentConnection = model.globals.stores.settings.activeConnection;
      const currentMr = info.mergeRequestDetail;
      return (
        !signal.aborted &&
        currentConnection?.id === connection.id &&
        currentConnection.credentialsRevision ===
          connection.credentialsRevision &&
        page.project?.id === project.id &&
        info.selectedDiffVersionId === null &&
        currentMr?.iid === mergeRequest.iid &&
        gitlabReviewHeadKey(currentMr) === reviewHeadKey
      );
    };
    if (!isCurrent()) return false;
    const latest = await gitlabApi.getMergeRequestDetail(
      connection,
      project,
      mergeRequest.iid,
      signal,
    );
    return (
      isCurrent() &&
      gitlabReviewHeadKey(latest) === reviewHeadKey &&
      (!latest.sha || latest.sha === latest.diff_refs?.head_sha)
    );
  };
}

function getReviewStatus(
  error: string | false | null,
  saveError: { path: string; message: string } | null,
  preparing: boolean,
) {
  return (
    <>
      {error && <StatusMessage error>{error}</StatusMessage>}
      {saveError && (
        <StatusMessage error>
          {saveError.path} {t('review.couldNotSaveViewedStatus')}{' '}
          {saveError.message}
        </StatusMessage>
      )}
      {preparing && <StatusMessage>{t('review.preparingDiff')}</StatusMessage>}
    </>
  );
}

export const getGitlabReviewProps = (
  model: MergeRequestDetailVM,
): CodeReviewProps => {
  const page = model.parentViewModel;
  const info = page.mrInfo;
  const detail = info.detailView;
  if (!detail) return {};

  const review = info.reviewedFiles;
  const repository = page.parentViewModel;
  const project = page.project;
  const connection = model.globals.stores.settings.activeConnection;
  const { mergeRequest, changesError, isPreparingDiffs, discussions } = detail;
  const displayed = info.gitDiff.reviewDiff;
  const changes = displayed?.changes ?? [];
  const {
    revision: diffRevision,
    headRef,
    baseRef,
  } = displayed ?? {
    revision: detail.diffRevision,
    headRef: detail.headRef,
    baseRef: detail.baseRef,
  };
  const isStale = diffRevision !== detail.diffRevision;
  const projectLoadError = !project && repository.errorMessage;
  const preparing = isPreparingDiffs || (!project && repository.isLoading);
  const treeData = { changes, discussions: discussions ?? emptyDiscussions };
  const validateAiComment = isStale
    ? undefined
    : getAiCommentValidator(model, connection, project, mergeRequest);

  const props: CodeReviewProps = {
    revision: diffRevision,
    navigation: model.fileNavigation,
    onSelectFile: model.selectFile,
    treeData,
    fileReview: {
      store: review,
      head: headRef ?? '',
      base: baseRef ?? null,
      autoReview: isStale ? undefined : model.autoReview,
    },
    status: getReviewStatus(
      changesError || projectLoadError,
      review.error,
      preparing && !changes.length,
    ),
    footer: preparing && changes.length > 0 && (
      <StatusMessage>{t('review.preparingDiff')}</StatusMessage>
    ),
  };
  if (!changes.length && (preparing || changesError || projectLoadError))
    return props;
  return {
    ...props,
    diff: {
      ...treeData,
      aiReview:
        (project &&
          createAiReviewContext({
            connection,
            repository: project.path_with_namespace,
            projectId: project.id,
            number: mergeRequest.iid,
            revision: headRef,
            baseRevision: baseRef,
            title: mergeRequest.title,
            description: mergeRequest.description,
            reviewUrl: mergeRequest.web_url,
          })) ||
        undefined,
      ...getAiReviewLoaders(
        connection,
        project,
        mergeRequest.iid,
        () =>
          info.selectedDiffVersionId === null &&
          info.gitDiff.revision === diffRevision,
      ),
      validateAiComment,
      drafts: model.reviewSession.drafts(diffRevision),
      viewportLayout: model.reviewSession.layout(diffRevision),
      markdownScope: model.markdownScope,
      canComment: !isStale && detail.canCommentOnDiff,
      isSubmittingComment: info.isSubmittingDiffComment,
      submitCommentError: info.submitDiffCommentError,
      onAddComment: isStale ? ignoreStaleComment : info.submitDiffComment,
      onClearSubmitError: info.clearSubmitDiffCommentError,
      mergeRequestIid: mergeRequest.iid,
      mergeRequestVersionId: detail.selectedDiffVersionId ?? undefined,
      diffVersionHistory:
        project && connection && detail.diffVersions.length > 1
          ? getDiffVersionHistory(
              connection,
              project,
              mergeRequest,
              detail.diffVersions,
              detail.selectedDiffVersionId,
            )
          : undefined,
      headBranch: mergeRequest.source_branch ?? null,
      headRef: headRef ?? null,
      baseRef: baseRef ?? null,
      loadFileContent: info.loadDiffFileContent,
      loadFileImage: info.gitDiff.loadFileImage,
      onResolveThread: info.resolveDiscussion,
      resolvingDiscussionId: info.resolvingDiscussionId,
      getThreadVersionHint: model.getThreadVersionHint,
      onReplyThread: info.replyToDiscussion,
      replyingDiscussionId: info.replyingDiscussionId || null,
      replyErrorDiscussionId: info.replyDiscussionErrorKey || null,
      replyError: info.replyDiscussionError || null,
      onClearReplyError: info.clearReplyDiscussionError,
      ...model.noteActions,
    },
  };
};
