import { observer } from 'mobx-react-lite';
import { loadLatestBitbucketAiReview } from '@/shared/lib/ai/latest/bitbucket';
import { createAiReviewPublisher } from '@/shared/lib/ai/latest/publish';
import { createAiReviewContext } from '@/shared/lib/ai/review-context';
import { cloudReviewHeadKey } from '@/shared/lib/ai/review-snapshot';
import { forgePullRequestKey } from '@/shared/lib/forge/keys';
import { t } from '@/shared/lib/i18n';
import { CodeReview } from '@/widgets/code-review/ui';
import type { BitbucketReviewModel } from '../../../model/bitbucket/review';
import { ForgeQueryStatus } from '../query-status';

export const BitbucketChanges = observer(
  ({ model }: { model: BitbucketReviewModel }) => {
    const { scope, changes, comments, pending, error } = model;
    const request = model.workspace.pullRequest.data;
    if (!scope) return <p role="alert">{t('diff.couldNotLoadDiff2')}</p>;
    const aiRevision = model.aiHeadRevision;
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
            <ForgeQueryStatus query={changes} />
            <ForgeQueryStatus query={comments} />
          </>
        }
        diff={
          changes.data
            ? {
                changes: changes.data,
                sideBySideScope: [
                  'bitbucket',
                  scope.session.id,
                  scope.resource.repositoryId,
                  scope.resource.number,
                ],
                aiReview:
                  request &&
                  createAiReviewContext({
                    connection,
                    repository: scope.resource.repositoryId,
                    number: scope.resource.number,
                    revision: aiRevision,
                    baseRevision: scope.revision.base,
                    title: request.title,
                    description: request.description,
                    reviewUrl: request.webUrl,
                    sourceRepository: scope.revision.headRepository,
                    sourceBranch: request.sourceBranch,
                  }),
                loadLatestAiReview: connection
                  ? (signal: AbortSignal) =>
                      loadLatestBitbucketAiReview(
                        connection,
                        scope.bitbucket,
                        scope.resource,
                        signal,
                        createAiReviewPublisher(
                          forgePullRequestKey(scope.session, scope.resource),
                          cloudReviewHeadKey,
                          () => !signal.aborted,
                        ),
                      )
                  : undefined,
                discussions: model.discussions,
                canComment: model.canComment,
                isSubmittingComment: pending !== null,
                submitCommentError:
                  error?.action === 'inline' ? error.message : null,
                onAddComment: model.addComment,
                onClearSubmitError: model.reset,
                onReplyThread: model.reply,
                replyingDiscussionId: pending === 'inline' ? null : pending,
                replyErrorDiscussionId: error?.action,
                replyError: error?.message,
                onClearReplyError: model.reset,
                headRef: 'head',
                baseRef: 'base',
                loadFileContent: model.loadFileContent,
              }
            : undefined
        }
      />
    );
  },
);
