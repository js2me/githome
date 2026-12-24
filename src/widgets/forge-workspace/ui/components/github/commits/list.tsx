import { mergeProps } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import type { GithubReviewCommits } from '../../../../model/github/commits/review-commits';
import { ForgeLoadMore } from '../../load-more';
import { ForgeQueryStatus } from '../../query-status';
export const GithubCommitList = (_props: {
  model: GithubReviewCommits;
  onSelect: (sha: string | null) => void;
  inPicker?: boolean;
}) => {
  const _values = mergeProps(
    {
      inPicker: false,
    },
    _props,
  );
  const model = _values.model;
  return (
    <>
      <ForgeQueryStatus query={model.history} />
      <ul>
        {model.history.data?.pages
          .flatMap(({ items }) => items)
          .map(({ sha, commit }) => (
            <li class="flex items-center gap-1.5 pe-2">
              <button
                type="button"
                class="mr-commit-row"
                aria-current={sha === model.selectedSha ? 'true' : undefined}
                onClick={() => _values.onSelect(sha)}
              >
                <span class="mr-commit-message min-w-0" title={commit.message}>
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
      {model.history.data?.pages.every(({ items }) => !items.length) && (
        <p class="mr-pane-message">{t('workbench.commitUnavailable')}</p>
      )}
      {!_values.inPicker && <ForgeLoadMore query={model.history} />}
    </>
  );
};
