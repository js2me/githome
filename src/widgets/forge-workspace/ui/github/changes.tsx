import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { CodeReview } from '@/widgets/code-review';
import type { GithubReviewModel } from '../../model/github/review';
import { ForgeLoadMore } from '../load-more';
import { ForgeQueryStatus } from '../query-status';
import { GithubCommitReview } from './commits/commit-review';
import { GithubCommitSelect } from './commits/commit-select';
import { GithubReviewActions } from './review-actions';

export const GithubChanges = observer(
  ({
    model,
    includeReview = true,
  }: {
    model: GithubReviewModel;
    includeReview?: boolean;
  }) => {
    const { changes, files, inline, revision, state } = model;
    const { viewedFiles, commits, noteActions } = model;
    if (commits.selectedSha) return <GithubCommitReview model={commits} />;
    const viewedError = viewedFiles.error;
    const total = model.parent.pullRequest.data?.changedFiles ?? 0;
    if (!revision) return <p role="alert">{t('diff.couldNotLoadDiff2')}</p>;

    return (
      <CodeReview
        revision={JSON.stringify([
          model.parent.repository,
          model.parent.number,
          revision.head,
          revision.base,
        ])}
        treeFooter={
          <>
            {commits.scope && (
              <GithubCommitSelect
                query={commits.history}
                selected={null}
                onSelect={commits.select}
                defaultLabel={t('review.changes')}
              />
            )}
            <ForgeLoadMore query={changes} />
          </>
        }
        fileReview={{
          store: viewedFiles,
          head: revision.head,
          base: revision.base,
          autoReview: model.autoReview,
        }}
        status={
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
              <p role="status" className="text-fg-muted text-sm">
                {t('forge.reviewStateUnavailable')}
              </p>
            )}
            {total > 3000 && <p role="status">{t('forge.fileLimit')}</p>}
          </>
        }
        diff={
          changes.data
            ? {
                changes: files,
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
                  typeof model.pending === 'object'
                    ? model.pending?.replyTo
                    : null,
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
                openFileHref: (change) =>
                  model.buildFileHref(change, revision.head),
                headRef: 'head',
                baseRef: 'base',
                headBranch: model.parent.pullRequest.data?.sourceBranch,
                mergeRequestIid: model.parent.number ?? undefined,
                loadFileContent: model.loadFileContent,
                loadFileImage: model.loadFileImage,
              }
            : undefined
        }
        footer={includeReview && <GithubReviewActions model={model} />}
      />
    );
  },
);
