import { t } from '@/shared/lib/i18n';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import type { CodeReviewProps } from '@/widgets/code-review/model/props';
import type { GithubReviewCommits } from '../../../../model/github/commits/review-commits';
import { ForgeQueryStatus } from '../../query-status';

const ignore = () => {};
const reject = async () => false;

export function getGithubCommitProps(
  model: GithubReviewCommits,
): CodeReviewProps {
  const { selected, selectedSha, changes, history } = model;
  const pages = changes.data?.pages;
  const missing = history.data && !selected && !history.hasNextPage;
  return {
    revision: selectedSha ?? undefined,
    status: (
      <>
        <ForgeQueryStatus query={changes} />
        {missing && <p role="alert">{t('workbench.commitUnavailable')}</p>}
        {selected && (
          <div className="min-w-0">
            <h2 className="font-semibold">
              {selected.commit.message.split('\n', 1)[0]}
            </h2>
            <p className="text-fg-muted text-xs">
              {selected.commit.author?.name} ·{' '}
              <CommitFilesLink
                sha={selected.sha}
                label={selected.sha.slice(0, 12)}
                href={model.review.commitFilesHref(selected.sha)}
              />
            </p>
          </div>
        )}
      </>
    ),
    diff:
      selected && pages
        ? {
            changes: pages.flatMap(({ items }) => items),
            discussions: [],
            canComment: false,
            isSubmittingComment: false,
            submitCommentError: null,
            onAddComment: reject,
            onClearSubmitError: ignore,
            openFileHref: (change) =>
              model.review.buildFileHref(change, selected.sha),
            headRef: selected.sha,
            baseRef: selected.parents[0]?.sha ?? null,
            loadFileContent: model.loadText,
            loadFileImage: model.loadImage,
          }
        : undefined,
  };
}
