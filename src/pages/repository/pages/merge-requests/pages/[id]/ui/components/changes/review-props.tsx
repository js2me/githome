import { gitlabApi } from '@/shared/api/gitlab';
import type {
  GitLabDiscussionDC,
  GitLabMergeRequestDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab/data-contracts';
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
import { draftNoteActions } from '../../../model/discussions/drafts/actions';
import type { MergeRequestDetailVM } from '../../../model/merge-request-detail';
import type { MrInfoModel } from '../../../model/mr-info';

const emptyDiscussions: GitLabDiscussionDC[] = [];
const ignoreStaleComment = async () => false;
function canSuggestChanges(info: MrInfoModel, headRef?: string | null) {
  const mr = info.mergeRequestDetail;
  return (
    mr?.state === 'opened' &&
    info.canReviewCurrentHead &&
    info.selectedDiffVersionId === null &&
    (!mr.sha || mr.sha === headRef)
  );
}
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
  saveError: {
    path: string;
    message: string;
  } | null,
  preparing: boolean,
  unavailable: boolean,
) {
  return (
    <>
      {error && <StatusMessage error={!unavailable}>{error}</StatusMessage>}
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
  const isStale = info.gitDiff.showingPreviousDiff;
  const projectLoadError = !project && !displayed && repository.errorMessage;
  const unavailable =
    info.gitDiff.unavailable || (!project && repository.projectUnavailable);
  const preparing =
    !unavailable &&
    !displayed?.complete &&
    (isPreparingDiffs || (!project && repository.isLoading));
  const treeData = {
    changes,
    discussions: discussions ?? emptyDiscussions,
  };
  const validateAiComment = isStale
    ? undefined
    : getAiCommentValidator(model, connection, project, mergeRequest);
  const props: CodeReviewProps = {
    revision: diffRevision,
    navigation: model.fileNavigation,
    onSelectFile: model.selectFile,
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
      unavailable,
    ),
    footer: preparing && changes.length > 0 && (
      <StatusMessage>{t('review.preparingDiff')}</StatusMessage>
    ),
  };
  if (!displayed) return props;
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
      sideBySideScope: model.sideBySideScope,
      markdownScope: model.markdownScope,
      navigationProjectId: mergeRequest.source_project_id ?? project?.id,
      canComment: detail.canCommentOnDiff,
      canSuggest: canSuggestChanges(info, headRef),
      draftReview: draftNoteActions(info, diffRevision),
      isSubmittingComment: info.isSubmittingDiffComment,
      submitCommentError: info.submitDiffCommentError,
      onAddComment: isStale ? ignoreStaleComment : info.submitDiffComment,
      onClearSubmitError: info.clearSubmitDiffCommentError,
      mergeRequestIid: mergeRequest.iid,
      mergeRequestVersionId: detail.selectedDiffVersionId ?? undefined,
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
