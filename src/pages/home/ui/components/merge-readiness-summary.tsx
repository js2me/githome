import { createMemo, For, Show } from 'solid-js';
import type { ReviewInbox } from '@/features/review-inbox';
import { mergeReadinessStatuses } from '@/features/review-inbox/model/merge-readiness';
import { getLocale, t } from '@/shared/lib/i18n';
export const MergeReadinessSummary = (props: { inbox: ReviewInbox }) => {
  const number = createMemo(() => new Intl.NumberFormat(getLocale()));
  const visibleSummary = () => {
    const summary = props.inbox.mergeSummary;
    return summary?.total || props.inbox.mergeStatusFilter ? summary : null;
  };
  return (
    <Show when={visibleSummary()}>
      {(summary) => (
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
              <strong>{number().format(summary().total)}</strong>
            </button>
            <For each={mergeReadinessStatuses}>
              {(status) => (
                <button
                  class="home-merge-filter"
                  type="button"
                  data-status={status}
                  aria-pressed={props.inbox.mergeStatusFilter === status}
                  disabled={
                    summary().counts[status] === 0 &&
                    props.inbox.mergeStatusFilter !== status
                  }
                  onClick={() => props.inbox.setMergeStatusFilter(status)}
                >
                  <span class="home-merge-dot" aria-hidden="true" />
                  {t(`home.mergeSummary.${status}`)}
                  <strong>{number().format(summary().counts[status])}</strong>
                </button>
              )}
            </For>
          </div>
          {summary().total > 0 && (
            <div class="home-merge-distribution" aria-hidden="true">
              <For
                each={mergeReadinessStatuses.filter(
                  (status) => summary().counts[status] > 0,
                )}
              >
                {(status) => (
                  <span
                    data-status={status}
                    style={{
                      'flex-grow': summary().counts[status],
                    }}
                  />
                )}
              </For>
            </div>
          )}
          {(props.inbox.query.hasNextPage ||
            props.inbox.resultQuery.hasNextPage) && (
            <span class="home-merge-partial">
              {t('home.mergeSummary.loaded')}
            </span>
          )}
        </div>
      )}
    </Show>
  );
};
