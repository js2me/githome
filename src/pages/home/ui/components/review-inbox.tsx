import { GitLabReviewRows } from '@/entities/gitlab-merge-requests/ui';
import type { ReviewInbox as ReviewInboxModel } from '@/features/review-inbox';
import { t } from '@/shared/lib/i18n';
import { CircleCheck } from '@/shared/lib/solid/icons';
import { HomeReviewPanel } from '@/shared/ui/home-dashboard/ui/components/review-panel';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { MergeReadinessSummary } from './merge-readiness-summary';
export const ReviewInbox = (props: { reviewInbox: ReviewInboxModel }) => {
  return (
    <HomeReviewPanel
      title={t('common.mergeRequests')}
      scopes={(['reviewer', 'author'] as const).map((scope) => ({
        id: scope,
        label:
          scope === 'reviewer' ? t('home.forMyReview') : t('home.createdByMe'),
        active: props.reviewInbox.scope === scope,
        select: () => props.reviewInbox.setScope(scope),
      }))}
      loadMore={
        props.reviewInbox.canLoadMore
          ? {
              load: props.reviewInbox.loadMore,
              busy: props.reviewInbox.resultQuery.isFetching,
              loading: props.reviewInbox.resultQuery.isFetchingNextPage,
            }
          : undefined
      }
    >
      {props.reviewInbox.scope === 'author' && (
        <MergeReadinessSummary inbox={props.reviewInbox} />
      )}
      {props.reviewInbox.notCached && (
        <StatusMessage className="m-4">
          {t('connection.notSaved')}
        </StatusMessage>
      )}
      {!props.reviewInbox.notCached &&
        props.reviewInbox.isLoading &&
        !props.reviewInbox.hasRequests && (
          <p class="home-empty-state" role="status">
            {t('home.loadingMergeRequests')}
          </p>
        )}
      {props.reviewInbox.hasRequests && (
        <ul class="home-inbox-list">
          {props.reviewInbox.pages.map((page) => (
            <GitLabReviewRows
              rows={page.items}
              onSelect={props.reviewInbox.openRequest}
            />
          ))}
        </ul>
      )}
      {props.reviewInbox.error ? (
        <StatusMessage className="m-4" error>
          {t('home.loadMergeRequestsFailed')}{' '}
          <button
            class="font-semibold underline"
            type="button"
            onClick={props.reviewInbox.retry}
          >
            {t('common.retry')}
          </button>
        </StatusMessage>
      ) : null}
      {!props.reviewInbox.notCached &&
        !props.reviewInbox.isLoading &&
        !props.reviewInbox.error &&
        !props.reviewInbox.hasRequests && (
          <div class="home-empty-state" role="status">
            <CircleCheck
              className="mx-auto mb-3 size-6 text-[var(--color-success-fg)]"
              aria-hidden="true"
            />
            {props.reviewInbox.mergeStatusFilter
              ? t('home.mergeSummary.noMatch')
              : props.reviewInbox.filter.trim()
                ? t('workbench.noMatchingRequests')
                : props.reviewInbox.scope === 'reviewer'
                  ? t('home.noMergeRequestsAreAssignedToYou')
                  : t('home.youHaveNoOpenMergeRequestsYet')}
          </div>
        )}
    </HomeReviewPanel>
  );
};
