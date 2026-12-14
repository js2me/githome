import { CircleCheck } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { GitLabReviewRows } from '@/entities/gitlab-merge-requests/ui';
import type { ReviewInbox as ReviewInboxModel } from '@/features/review-inbox';
import { t } from '@/shared/lib/i18n';
import { HomeReviewPanel } from '@/shared/ui/home-dashboard/ui/components/review-panel';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { MergeReadinessSummary } from './merge-readiness-summary';

export const ReviewInbox = observer(
  ({ reviewInbox }: { reviewInbox: ReviewInboxModel }) => (
    <HomeReviewPanel
      title={t('common.mergeRequests')}
      scopes={(['reviewer', 'author'] as const).map((scope) => ({
        id: scope,
        label:
          scope === 'reviewer' ? t('home.forMyReview') : t('home.createdByMe'),
        active: reviewInbox.scope === scope,
        select: () => reviewInbox.setScope(scope),
      }))}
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
      {reviewInbox.scope === 'author' && (
        <MergeReadinessSummary inbox={reviewInbox} />
      )}
      {reviewInbox.notCached && (
        <StatusMessage className="m-4">
          {t('connection.notSaved')}
        </StatusMessage>
      )}
      {!reviewInbox.notCached &&
        reviewInbox.isLoading &&
        !reviewInbox.hasRequests && (
          <p className="home-empty-state" role="status">
            {t('home.loadingMergeRequests')}
          </p>
        )}
      {reviewInbox.hasRequests && (
        <ul className="home-inbox-list">
          {reviewInbox.pages.map((page) => (
            <GitLabReviewRows
              key={page.page}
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
            className="font-semibold underline"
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
          <div className="home-empty-state" role="status">
            <CircleCheck
              className="mx-auto mb-3 size-6 text-[var(--color-success-fg)]"
              aria-hidden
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
  ),
);
