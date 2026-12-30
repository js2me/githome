import { useViewModel } from 'mobx-view-model-solid';
import { GitLabReviewRows } from '@/entities/gitlab-merge-requests/ui';
import { t } from '@/shared/lib/i18n';
import { CircleCheck } from '@/shared/lib/solid/icons';
import { HomeReviewPanel } from '@/shared/ui/home-dashboard/ui/components/review-panel';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { HomePageVM } from '../../model/vm';
import { MergeReadinessSummary } from './merge-readiness-summary';

const scopes = [
  ['reviewer', 'home.forMyReview'],
  ['author', 'home.createdByMe'],
] as const;

export const ReviewInbox = () => {
  const { reviewInbox } = useViewModel(HomePageVM);
  return (
    <HomeReviewPanel
      title={t('common.mergeRequests')}
      scopes={scopes}
      scope={reviewInbox.scope}
      onScopeChange={reviewInbox.setScope}
      loadMore={
        reviewInbox.canLoadMore
          ? {
              load: reviewInbox.loadMore,
              busy: reviewInbox.resultQuery.isFetching,
              loading: reviewInbox.resultQuery.isFetchingNextPage,
            }
          : undefined
      }
    >
      {reviewInbox.scope === 'author' && <MergeReadinessSummary />}
      {reviewInbox.notCached && (
        <StatusMessage className="m-4">
          {t('connection.notSaved')}
        </StatusMessage>
      )}
      {!reviewInbox.notCached &&
        reviewInbox.isLoading &&
        !reviewInbox.hasRequests && (
          <p class="home-empty-state" role="status">
            {t('home.loadingMergeRequests')}
          </p>
        )}
      {reviewInbox.hasRequests && (
        <ul class="home-inbox-list">
          {reviewInbox.pages.map((page) => (
            <GitLabReviewRows
              rows={page.items}
              onSelect={reviewInbox.openRequest}
            />
          ))}
        </ul>
      )}
      {reviewInbox.error ? (
        <StatusMessage className="m-4" error>
          {t('home.loadMergeRequestsFailed')}{' '}
          <button
            class="font-semibold underline"
            type="button"
            onClick={reviewInbox.retry}
          >
            {t('common.retry')}
          </button>
        </StatusMessage>
      ) : null}
      {!reviewInbox.notCached &&
        !reviewInbox.isLoading &&
        !reviewInbox.error &&
        !reviewInbox.hasRequests && (
          <div class="home-empty-state" role="status">
            <CircleCheck
              className="mx-auto mb-3 size-6 text-[var(--color-success-fg)]"
              aria-hidden="true"
            />
            {reviewInbox.mergeStatusFilter
              ? t('home.mergeSummary.noMatch')
              : reviewInbox.filter.trim()
                ? t('workbench.noMatchingRequests')
                : reviewInbox.scope === 'reviewer'
                  ? t('home.noMergeRequestsAreAssignedToYou')
                  : t('home.youHaveNoOpenMergeRequestsYet')}
          </div>
        )}
    </HomeReviewPanel>
  );
};
