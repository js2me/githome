import { loadLatestGithubAiReview } from '@/shared/lib/ai/latest/github';
import { createAiReviewPublisher } from '@/shared/lib/ai/latest/publish';
import { createAiReviewContext } from '@/shared/lib/ai/review-context';
import { cloudReviewHeadKey } from '@/shared/lib/ai/review-snapshot';
import { forgePullRequestKey } from '@/shared/lib/forge/keys';
import { t } from '@/shared/lib/i18n';
import type { CodeReviewProps } from '@/widgets/code-review/model/props';
import type { GithubReviewTab } from '../../../model/github/navigation/review-tab';
import type { GithubReviewModel } from '../../../model/github/review';
import { ForgeQueryStatus } from '../query-status';
export function getGithubReviewProps(
  model: GithubReviewModel,
  tab: GithubReviewTab,
): CodeReviewProps {
  const { changes, files, inline, revision, state, viewedFiles, noteActions } =
    model;
  const viewedError = viewedFiles.error;
  const request = model.parent.pullRequest.data;
  const scope = model.scope;
  const account = model.parent.globals.stores.settings.activeForgeItem;
  const connection =
    account?.provider === 'github' && account.id === scope?.session.id
      ? account
      : null;
  const total = request?.changedFiles ?? 0;
  if (!revision)
    return {
      status: <p role="alert">{t('diff.couldNotLoadDiff2')}</p>,
    };
  const diffRevision = JSON.stringify([
    model.parent.repository,
    model.parent.number,
    revision.head,
    revision.base,
  ]);
  return {
    revision: diffRevision,
    fileReview: {
      store: viewedFiles,
      head: revision.head,
      base: revision.base,
      autoReview: tab.autoReviewMode,
    },
    status: (
      <>
        <ForgeQueryStatus query={changes} />
        <ForgeQueryStatus query={inline} />
        {state.error && <p role="alert">{state.error}</p>}
        {viewedError && (
          <p role="alert">
            {viewedError instanceof Error
              ? viewedError.message
              : `${viewedError.path} ${t('review.couldNotSaveViewedStatus')} ${viewedError.error.message}`}
          </p>
        )}
        {state.threads.error && (
          <p role="status" class="text-fg-muted text-sm">
            {t('forge.reviewStateUnavailable')}
          </p>
        )}
        {total > 3000 && <p role="status">{t('forge.fileLimit')}</p>}
      </>
    ),
    diff: changes.data
      ? {
          changes: files,
          aiReview:
            request && scope
              ? createAiReviewContext({
                  connection,
                  repository: scope.resource.repositoryId,
                  number: scope.resource.number,
                  revision: revision.head,
                  baseRevision: revision.base,
                  title: request.title,
                  description: request.description,
                  reviewUrl: request.webUrl,
                })
              : undefined,
          loadLatestAiReview:
            connection && scope
              ? (signal: AbortSignal) =>
                  loadLatestGithubAiReview(
                    connection,
                    scope.github,
                    scope.resource,
                    signal,
                    createAiReviewPublisher(
                      forgePullRequestKey(scope.session, scope.resource),
                      cloudReviewHeadKey,
                      () => !signal.aborted && !model.commits.selectedSha,
                    ),
                  )
              : undefined,
          drafts: tab.drafts(diffRevision),
          viewportLayout: tab.layout(diffRevision),
          sideBySideScope: scope
            ? [
                'github',
                scope.session.id,
                scope.resource.repositoryId,
                scope.resource.number,
              ]
            : undefined,
          discussions: model.discussions,
          canComment: model.canComment,
          isSubmittingComment: model.pending !== null,
          submitCommentError: model.inlineError,
          onAddComment: model.addComment,
          onClearSubmitError: model.clearInlineError,
          onResolveThread: state.resolve,
          resolvingDiscussionId: state.savingThread,
          onReplyThread: model.reply,
          replyingDiscussionId:
            typeof model.pending === 'object' ? model.pending?.replyTo : null,
          replyErrorDiscussionId: model.replyError?.id,
          replyError: model.replyError?.message,
          onClearReplyError: model.clearReplyError,
          currentUserId: noteActions.currentUserId,
          onUpdateDiscussionNote: noteActions.update,
          onDeleteDiscussionNote: noteActions.remove,
          updatingNoteKey: noteActions.updatingNoteKey,
          deletingNoteKey: noteActions.deletingNoteKey,
          updateNoteError: noteActions.updateNoteError,
          deleteNoteErrorKey: noteActions.deleteNoteErrorKey,
          deleteNoteError: noteActions.deleteNoteError,
          onClearUpdateNoteError: noteActions.clearUpdateError,
          onClearDeleteNoteError: noteActions.clearDeleteError,
          openFileHref: (change) => model.buildFileHref(change, revision.head),
          headRef: 'head',
          baseRef: 'base',
          headBranch: model.parent.pullRequest.data?.sourceBranch,
          mergeRequestIid: model.parent.number ?? undefined,
          loadFileContent: model.loadFileContent,
          loadFileImage: model.loadFileImage,
        }
      : undefined,
  };
}
