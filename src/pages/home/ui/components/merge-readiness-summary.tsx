import { observer } from 'mobx-react-lite';
import type { ReviewInbox } from '@/features/review-inbox';
import { mergeReadinessStatuses } from '@/features/review-inbox/model/merge-readiness';
import { getLocale, t } from '@/shared/lib/i18n';

export const MergeReadinessSummary = observer(
  ({ inbox }: { inbox: ReviewInbox }) => {
    const { mergeSummary, mergeStatusFilter } = inbox;
    if (!mergeSummary || (!mergeSummary.total && !mergeStatusFilter))
      return null;

    const { counts, total } = mergeSummary;
    const number = new Intl.NumberFormat(getLocale());

    return (
      <div className="home-merge-summary">
        <div
          className="home-merge-filters"
          role="group"
          aria-label={t('home.mergeSummary.label')}
        >
          <button
            className="home-merge-filter"
            type="button"
            aria-pressed={mergeStatusFilter === null}
            onClick={() => inbox.setMergeStatusFilter(null)}
          >
            {t('home.mergeSummary.all')}
            <strong>{number.format(total)}</strong>
          </button>
          {mergeReadinessStatuses.map((status) => (
            <button
              key={status}
              className="home-merge-filter"
              type="button"
              data-status={status}
              aria-pressed={mergeStatusFilter === status}
              disabled={counts[status] === 0 && mergeStatusFilter !== status}
              onClick={() => inbox.setMergeStatusFilter(status)}
            >
              <span className="home-merge-dot" aria-hidden />
              {t(`home.mergeSummary.${status}`)}
              <strong>{number.format(counts[status])}</strong>
            </button>
          ))}
        </div>
        {total > 0 && (
          <div className="home-merge-distribution" aria-hidden>
            {mergeReadinessStatuses.map((status) =>
              counts[status] > 0 ? (
                <span
                  key={status}
                  data-status={status}
                  style={{ flexGrow: counts[status] }}
                />
              ) : null,
            )}
          </div>
        )}
        {(inbox.query.hasNextPage || inbox.resultQuery.hasNextPage) && (
          <span className="home-merge-partial">
            {t('home.mergeSummary.loaded')}
          </span>
        )}
      </div>
    );
  },
);
