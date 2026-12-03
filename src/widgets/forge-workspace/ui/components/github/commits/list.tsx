import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { GithubReviewCommits } from '../../../../model/github/commits/review-commits';
import { ForgeLoadMore } from '../../load-more';
import { ForgeQueryStatus } from '../../query-status';

export const GithubCommitList = observer(
  ({
    model,
    onSelect,
  }: {
    model: GithubReviewCommits;
    onSelect: (sha: string | null) => void;
  }) => {
    const { history, selectedSha } = model;
    return (
      <>
        <ForgeQueryStatus query={history} />
        <ul>
          {history.data?.pages
            .flatMap(({ items }) => items)
            .map(({ sha, commit }) => (
              <li key={sha}>
                <button
                  type="button"
                  className="mr-commit-row"
                  aria-current={sha === selectedSha ? 'true' : undefined}
                  onClick={() => onSelect(sha)}
                >
                  <code className="shrink-0 text-brand text-xs">
                    {sha.slice(0, 7)}
                  </code>
                  <span className="min-w-0 break-words">
                    {commit.message.split('\n', 1)[0]}
                  </span>
                </button>
              </li>
            ))}
        </ul>
        {history.data?.pages.every(({ items }) => !items.length) && (
          <p className="mr-pane-message">{t('workbench.commitUnavailable')}</p>
        )}
        <ForgeLoadMore query={history} />
      </>
    );
  },
);
