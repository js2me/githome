import { GitLabReviewRows } from '@/entities/gitlab-merge-requests/ui';
import type { ReviewInbox as ReviewInboxModel } from '@/features/review-inbox';
import { t } from '@/shared/lib/i18n';
import { CircleCheck } from '@/shared/lib/solid/icons';
import { HomeReviewPanel } from '@/shared/ui/home-dashboard/ui/components/review-panel';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { MergeReadinessSummary } from './merge-readiness-summary';
export const ReviewInbox = (_props: { reviewInbox: ReviewInboxModel }) => {
  return (
    <HomeReviewPanel
      title={t('common.mergeRequests')}
      scopes={(['reviewer', 'author'] as const).map((scope) => ({
        id: scope,
        label:
          scope === 'reviewer' ? t('home.forMyReview') : t('home.createdByMe'),
        active: _props.reviewInbox.scope === scope,
        select: () => _props.reviewInbox.setScope(scope),
      }))}
      loadMore={
        _props.reviewInbox.canLoadMore
          ? {
              load: _props.reviewInbox.loadMore,
              busy: _props.reviewInbox.resultQuery.isFetching,
              loading: _props.reviewInbox.resultQuery.isFetchingNextPage,
            }
          : undefined
      }
    >
      {_props.reviewInbox.scope === 'author' && (
        <MergeReadinessSummary inbox={_props.reviewInbox} />
      )}
      {_props.reviewInbox.notCached && (
        <StatusMessage className="m-4">
          {t('connection.notSaved')}
        </StatusMessage>
      )}
      {!_props.reviewInbox.notCached &&
        _props.reviewInbox.isLoading &&
        !_props.reviewInbox.hasRequests && (
          <p class="home-empty-state" role="status">
            {t('home.loadingMergeRequests')}
          </p>
        )}
      {_props.reviewInbox.hasRequests && (
        <ul class="home-inbox-list">
          {_props.reviewInbox.pages.map((page) => (
            <GitLabReviewRows
              rows={page.items}
              onSelect={_props.reviewInbox.openRequest}
            />
          ))}
        </ul>
      )}
      {_props.reviewInbox.error ? (
        <StatusMessage className="m-4" error>
          {t('home.loadMergeRequestsFailed')}{' '}
          <button
            class="font-semibold underline"
            type="button"
            onClick={_props.reviewInbox.retry}
          >
            {t('common.retry')}
          </button>
        </StatusMessage>
      ) : null}
      {!_props.reviewInbox.notCached &&
        !_props.reviewInbox.isLoading &&
        !_props.reviewInbox.error &&
        !_props.reviewInbox.hasRequests && (
          <div class="home-empty-state" role="status">
            <CircleCheck
              className="mx-auto mb-3 size-6 text-[var(--color-success-fg)]"
              aria-hidden="true"
            />
            {_props.reviewInbox.mergeStatusFilter
              ? t('home.mergeSummary.noMatch')
              : _props.reviewInbox.filter.trim()
                ? t('workbench.noMatchingRequests')
                : _props.reviewInbox.scope === 'reviewer'
                  ? t('home.noMergeRequestsAreAssignedToYou')
                  : t('home.youHaveNoOpenMergeRequestsYet')}
          </div>
        )}
    </HomeReviewPanel>
  );
};
