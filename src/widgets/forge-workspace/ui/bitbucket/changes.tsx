import { observer } from 'mobx-react-lite';
import { createAiReviewContext } from '@/shared/lib/ai/review-context';
import { t } from '@/shared/lib/i18n';
import { CodeReview } from '@/widgets/code-review';
import type { BitbucketReviewModel } from '../../model/bitbucket/review';
import { ForgeQueryStatus } from '../query-status';

export const BitbucketChanges = observer(
  ({ model }: { model: BitbucketReviewModel }) => {
    const { scope, changes, comments, pending, error } = model;
    const request = model.workspace.pullRequest.data;
    if (!scope) return <p role="alert">{t('diff.couldNotLoadDiff2')}</p>;
    const aiRevision = model.aiHeadRevision;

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
                aiReview:
                  request &&
                  createAiReviewContext({
                    connection:
                      model.workspace.globals.stores.settings.activeForgeItem,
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
