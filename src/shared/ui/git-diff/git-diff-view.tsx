import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message';
import { ReviewAiThreads } from './ai/ui/review-threads';
import { GitDiffFile } from './components/file/git-diff-file';
import { ReviewedDiffStack } from './components/file/reviewed-diff-stack';
import './styles.css';
import { withPropsViewModel } from 'mobx-view-model-react';
import { GitDiffVM } from './model/git-diff-vm';

export const GitDiffView = withPropsViewModel(
  GitDiffVM,
  ({
    model: {
      payload: { changes, hiddenFileKeys, fileReview },
      visibleFiles,
      aiDiscussions,
      reviewedStackAnchor,
      listRef,
      collapseViewedFiles,
      canCollapseViewedFiles,
    },
  }) => {
    if (changes.length === 0) {
      return (
        <>
          <ReviewAiThreads model={aiDiscussions} />
          <StatusMessage>
            {t('diff.noChangesFoundInThisMergeRequest')}
          </StatusMessage>
        </>
      );
    }

    const reviewed = visibleFiles.filter(
      (file) => file.content.isInReviewedStack,
    );
    const anchor =
      reviewed.find((file) => file.fileKey === reviewedStackAnchor) ??
      reviewed[0];
    const files = visibleFiles
      .filter((file) => !file.content.isInReviewedStack || file === anchor)
      .flatMap((file) =>
        file.content.isInReviewedStack
          ? [
              <ReviewedDiffStack key="reviewed-stack" files={reviewed} />,
              ...reviewed.map((item) => (
                <GitDiffFile key={item.fileKey} model={item} />
              )),
            ]
          : [<GitDiffFile key={file.fileKey} model={file} />],
      );

    return (
      <>
        <ReviewAiThreads model={aiDiscussions} />
        {fileReview && hiddenFileKeys?.size !== changes.length && (
          <div className="mb-2 flex justify-end">
            <button
              className="glass-control rounded-md px-2.5 py-1.5 font-semibold text-xs disabled:opacity-50"
              type="button"
              disabled={!canCollapseViewedFiles}
              onClick={collapseViewedFiles}
            >
              {t('diff.collapseViewedFiles')}
            </button>
          </div>
        )}
        <div
          ref={listRef}
          className="git-diff flex flex-col gap-4 [overflow-anchor:none]"
        >
          {/* Keep the same React parent when a file moves into the stack. */}
          {hiddenFileKeys?.size === changes.length ? (
            <StatusMessage>{t('review.allFileGroupsHidden')}</StatusMessage>
          ) : (
            files
          )}
        </div>
      </>
    );
  },
);
