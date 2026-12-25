import type { ReviewInbox } from '@/features/review-inbox';
import { mergeReadinessStatuses } from '@/features/review-inbox/model/merge-readiness';
import { getLocale, t } from '@/shared/lib/i18n';
export const MergeReadinessSummary = (props: { inbox: ReviewInbox }) => {
  return (
    <>
      {(() => {
        if (
          !props.inbox.mergeSummary ||
          (!props.inbox.mergeSummary.total && !props.inbox.mergeStatusFilter)
        )
          return null;
        const { counts, total } = props.inbox.mergeSummary;
        const number = new Intl.NumberFormat(getLocale());
        return (
          <div class="home-merge-summary">
            <div
              class="home-merge-filters"
              role="group"
              aria-label={t('home.mergeSummary.label')}
            >
              <button
                class="home-merge-filter"
                type="button"
                aria-pressed={props.inbox.mergeStatusFilter === null}
                onClick={() => props.inbox.setMergeStatusFilter(null)}
              >
                {t('home.mergeSummary.all')}
                <strong>{number.format(total)}</strong>
              </button>
              {mergeReadinessStatuses.map((status) => (
                <button
                  class="home-merge-filter"
                  type="button"
                  data-status={status}
                  aria-pressed={props.inbox.mergeStatusFilter === status}
                  disabled={
                    counts[status] === 0 &&
                    props.inbox.mergeStatusFilter !== status
                  }
                  onClick={() => props.inbox.setMergeStatusFilter(status)}
                >
                  <span class="home-merge-dot" aria-hidden="true" />
                  {t(`home.mergeSummary.${status}`)}
                  <strong>{number.format(counts[status])}</strong>
                </button>
              ))}
            </div>
            {total > 0 && (
              <div class="home-merge-distribution" aria-hidden="true">
                {mergeReadinessStatuses.map((status) =>
                  counts[status] > 0 ? (
                    <span
                      data-status={status}
                      style={{
                        'flex-grow': counts[status],
                      }}
                    />
                  ) : null,
                )}
              </div>
            )}
            {(props.inbox.query.hasNextPage ||
              props.inbox.resultQuery.hasNextPage) && (
              <span class="home-merge-partial">
                {t('home.mergeSummary.loaded')}
              </span>
            )}
          </div>
        );
      })()}
    </>
  );
};
