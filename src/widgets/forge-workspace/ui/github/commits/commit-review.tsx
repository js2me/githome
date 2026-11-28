import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { CodeReview } from '@/widgets/code-review';
import type { GithubReviewCommits } from '../../../model/github/commits/review-commits';
import { ForgeLoadMore } from '../../load-more';
import { ForgeQueryStatus } from '../../query-status';
import { GithubCommitSelect } from './commit-select';

const ignore = () => {};
const reject = async () => false;

export const GithubCommitReview = observer(
  ({ model }: { model: GithubReviewCommits }) => {
    const { selected, selectedSha, changes, history } = model;
    const pages = changes.data?.pages;
    const missing = history.data && !selected && !history.hasNextPage;
    return (
      <CodeReview
        revision={selectedSha ?? undefined}
        treeFooter={
          <>
            <GithubCommitSelect
              query={history}
              selected={selectedSha}
              onSelect={model.select}
              defaultLabel={t('review.changes')}
            />
            <ForgeLoadMore query={changes} />
          </>
        }
        status={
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
                  <code>{selected.sha.slice(0, 12)}</code>
                </p>
              </div>
            )}
          </>
        }
        diff={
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
            : undefined
        }
      />
    );
  },
);
