import { MrStateBadge, ReviewStatuses } from '@/entities/gitlab-merge-requests';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { CircleCheck, CodePullRequestCheck } from '@/shared/lib/solid/icons';
import { HomeReviewPanel } from '@/shared/ui/home-dashboard/ui/components/review-panel';
import { HomeReviewRow } from '@/shared/ui/home-dashboard/ui/components/review-row';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { GithubNavigation } from '../../../../model/github/navigation/inbox';
export const GithubInbox = ({ model }: { model: GithubNavigation }) => {
  const rows = derived(
    () => model.inbox.data?.pages.flatMap(({ items }) => items) ?? [],
  );
  const loading = derived(
    () => model.account.isLoading || model.inbox.isLoading,
  );
  const error = derived(() => model.account.error ?? model.inbox.error);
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
        !error.value && model.inbox.hasNextPage
          ? {
              load: () => void model.inbox.fetchNextPage(),
              busy: model.inbox.isFetching,
              loading: model.inbox.isFetchingNextPage,
            }
          : undefined
      }
    >
      {loading.value && !rows.value.length && (
        <p class="home-empty-state" role="status">
          {t('forge.loading')}
        </p>
      )}
      {rows.value.length > 0 && (
        <ul class="home-inbox-list">
          {rows.value.map(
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
                    <MrStateBadge
                      mergeRequest={{
                        state: 'opened',
                        draft,
                      }}
                    />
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
                      <span class="home-request-detail text-[var(--color-success-fg)]">
                        <CodePullRequestCheck
                          className="size-3.5"
                          aria-hidden="true"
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
      {error.value ? (
        <StatusMessage className="m-4" error>
          {error.value.message}{' '}
          <button
            type="button"
            class="font-semibold underline"
            onClick={() => {
              if (model.account.error) void model.account.refetch();
              else if (model.inbox.isFetchNextPageError)
                void model.inbox.fetchNextPage();
              else void model.inbox.refetch();
            }}
          >
            {t('common.retry')}
          </button>
        </StatusMessage>
      ) : (
        !loading.value &&
        !rows.value.length &&
        !model.inbox.hasNextPage && (
          <div class="home-empty-state" role="status">
            <CircleCheck
              className="mx-auto mb-3 size-6 text-[var(--color-success-fg)]"
              aria-hidden="true"
            />
            {t('forge.noMatchingPullRequests')}
          </div>
        )
      )}
    </HomeReviewPanel>
  );
};
