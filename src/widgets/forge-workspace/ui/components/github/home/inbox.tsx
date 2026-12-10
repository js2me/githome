import { CircleCheck, CodePullRequestCheck } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { MrStateBadge, ReviewStatuses } from '@/entities/gitlab-merge-requests';
import { t } from '@/shared/lib/i18n';
import { HomeReviewPanel } from '@/shared/ui/home-dashboard/ui/components/review-panel';
import { HomeReviewRow } from '@/shared/ui/home-dashboard/ui/components/review-row';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { GithubNavigation } from '../../../../model/github/navigation/inbox';

export const GithubInbox = observer(
  ({ model }: { model: GithubNavigation }) => {
    const { account, inbox } = model;
    const rows = inbox.data?.pages.flatMap(({ items }) => items) ?? [];
    const loading = account.isLoading || inbox.isLoading;
    const error = account.error ?? inbox.error;
    return (
      <HomeReviewPanel
        title={t('forge.pullRequests')}
        scopes={(['review', 'mine'] as const).map((mode) => ({
          id: mode,
          label: mode === 'review' ? t('home.forMyReview') : t('review.mine'),
          active: mode === model.mode,
          select: () => model.setMode(mode),
        }))}
        loadMore={
          !error && inbox.hasNextPage
            ? {
                load: () => void inbox.fetchNextPage(),
                busy: inbox.isFetching,
                loading: inbox.isFetchingNextPage,
              }
            : undefined
        }
      >
        {loading && !rows.length && (
          <p className="home-empty-state" role="status">
            {t('forge.loading')}
          </p>
        )}
        {rows.length > 0 && (
          <ul className="home-inbox-list">
            {rows.map(
              ({
                repository,
                number,
                title,
                draft,
                author,
                updatedAt,
                comments,
                sourceBranch,
                targetBranch,
                reviewDecision,
              }) => (
                <HomeReviewRow
                  key={`${repository}#${number}`}
                  href={model.parent.resourceHref(repository, number)}
                  title={title}
                  reference={`#${number}`}
                  path={repository}
                  author={author}
                  updatedAt={updatedAt}
                  comments={comments}
                  sourceBranch={sourceBranch}
                  targetBranch={targetBranch}
                  statuses={
                    <>
                      <MrStateBadge mergeRequest={{ state: 'opened', draft }} />
                      <ReviewStatuses
                        review={
                          reviewDecision === 'CHANGES_REQUESTED'
                            ? 'requested'
                            : reviewDecision === 'REVIEW_REQUIRED'
                              ? 'waiting'
                              : undefined
                        }
                      />
                      {reviewDecision === 'APPROVED' && (
                        <span className="home-request-detail text-[var(--color-success-fg)]">
                          <CodePullRequestCheck
                            className="size-3.5"
                            aria-hidden
                          />
                          {t('review.approved')}
                        </span>
                      )}
                    </>
                  }
                  onSelect={() =>
                    model.parent.openGithubResource(repository, number)
                  }
                />
              ),
            )}
          </ul>
        )}
        {error ? (
          <StatusMessage className="m-4" error>
            {error.message}{' '}
            <button
              type="button"
              className="font-semibold underline"
              onClick={() => {
                if (account.error) void account.refetch();
                else if (inbox.isFetchNextPageError) void inbox.fetchNextPage();
                else void inbox.refetch();
              }}
            >
              {t('common.retry')}
            </button>
          </StatusMessage>
        ) : (
          !loading &&
          !rows.length &&
          !inbox.hasNextPage && (
            <div className="home-empty-state" role="status">
              <CircleCheck
                className="mx-auto mb-3 size-6 text-[var(--color-success-fg)]"
                aria-hidden
              />
              {t('forge.noMatchingPullRequests')}
            </div>
          )
        )}
      </HomeReviewPanel>
    );
  },
);
