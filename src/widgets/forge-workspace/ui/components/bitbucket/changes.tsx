import { Show } from 'solid-js';
import { loadLatestBitbucketAiReview } from '@/shared/lib/ai/latest/bitbucket';
import { createAiReviewPublisher } from '@/shared/lib/ai/latest/publish';
import { createAiReviewContext } from '@/shared/lib/ai/review-context';
import { cloudReviewHeadKey } from '@/shared/lib/ai/review-snapshot';
import { forgePullRequestKey } from '@/shared/lib/forge/keys';
import { t } from '@/shared/lib/i18n';
import { CodeReview } from '@/widgets/code-review/ui';
import type { BitbucketReviewModel } from '../../../model/bitbucket/review';
import { ForgeQueryStatus } from '../query-status';
export const BitbucketChanges = ({
  model,
}: {
  model: BitbucketReviewModel;
}) => {
  return (
    <Show
      when={model.scope}
      keyed
      fallback={<p role="alert">{t('diff.couldNotLoadDiff2')}</p>}
    >
      {(scope) => {
        const account = model.workspace.globals.stores.settings.activeForgeItem;
        const connection =
          account?.provider === 'bitbucket' && account.id === scope.session.id
            ? account
            : null;

        return (
          <CodeReview
            revision={JSON.stringify([
              scope.resource.repositoryId,
              scope.resource.number,
              scope.revision.head,
              scope.revision.base,
            ])}
            status={
              <>
                <ForgeQueryStatus query={model.changes} />
                <ForgeQueryStatus query={model.comments} />
              </>
            }
            diff={
              model.changes.data
                ? {
                    changes: model.changes.data,
                    sideBySideScope: [
                      'bitbucket',
                      scope.session.id,
                      scope.resource.repositoryId,
                      scope.resource.number,
                    ],
                    aiReview:
                      model.workspace.pullRequest.data &&
                      createAiReviewContext({
                        connection,
                        repository: scope.resource.repositoryId,
                        number: scope.resource.number,
                        revision: model.aiHeadRevision,
                        baseRevision: scope.revision.base,
                        title: model.workspace.pullRequest.data.title,
                        description:
                          model.workspace.pullRequest.data.description,
                        reviewUrl: model.workspace.pullRequest.data.webUrl,
                        sourceRepository: scope.revision.headRepository,
                        sourceBranch:
                          model.workspace.pullRequest.data.sourceBranch,
                      }),
                    loadLatestAiReview: connection
                      ? (signal: AbortSignal) =>
                          loadLatestBitbucketAiReview(
                            connection,
                            scope.bitbucket,
                            scope.resource,
                            signal,
                            createAiReviewPublisher(
                              forgePullRequestKey(
                                scope.session,
                                scope.resource,
                              ),
                              cloudReviewHeadKey,
                              () => !signal.aborted,
                            ),
                          )
                      : undefined,
                    discussions: model.discussions,
                    canComment: model.canComment,
                    isSubmittingComment: model.pending !== null,
                    submitCommentError:
                      model.error?.action === 'inline'
                        ? model.error.message
                        : null,
                    onAddComment: model.addComment,
                    onClearSubmitError: model.reset,
                    onReplyThread: model.reply,
                    replyingDiscussionId:
                      model.pending === 'inline' ? null : model.pending,
                    replyErrorDiscussionId: model.error?.action,
                    replyError: model.error?.message,
                    onClearReplyError: model.reset,
                    headRef: 'head',
                    baseRef: 'base',
                    loadFileContent: model.loadFileContent,
                  }
                : undefined
            }
          />
        );
      }}
    </Show>
  );
};
