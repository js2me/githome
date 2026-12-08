import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import type { GithubReviewCommits } from '../../../../model/github/commits/review-commits';
import { ForgeLoadMore } from '../../load-more';
import { ForgeQueryStatus } from '../../query-status';

export const GithubCommitList = observer(
  ({
    model,
    onSelect,
    inPicker = false,
  }: {
    model: GithubReviewCommits;
    onSelect: (sha: string | null) => void;
    inPicker?: boolean;
  }) => {
    const { history, selectedSha } = model;
    return (
      <>
        <ForgeQueryStatus query={history} />
        <ul>
          {history.data?.pages
            .flatMap(({ items }) => items)
            .map(({ sha, commit }) => (
              <li key={sha} className="flex items-center gap-1.5 pe-2">
                <button
                  type="button"
                  className="mr-commit-row"
                  aria-current={sha === selectedSha ? 'true' : undefined}
                  onClick={() => onSelect(sha)}
                >
                  <span
                    className="mr-commit-message min-w-0"
                    title={commit.message}
                  >
                    {commit.message.split('\n', 1)[0]}
                  </span>
                </button>
                <CommitFilesLink
                  sha={sha}
                  label={sha.slice(0, 7)}
                  href={model.review.commitFilesHref(sha)}
                  className="shrink-0 text-xs"
                />
              </li>
            ))}
        </ul>
        {history.data?.pages.every(({ items }) => !items.length) && (
          <p className="mr-pane-message">{t('workbench.commitUnavailable')}</p>
        )}
        {!inPicker && <ForgeLoadMore query={history} />}
      </>
    );
  },
);
