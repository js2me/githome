import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, For, Show } from 'solid-js';
import { mergeReadinessStatuses } from '@/features/review-inbox/model/merge-readiness';
import { getLocale, t } from '@/shared/lib/i18n';
import { HomePageVM } from '../../model/vm';
export const MergeReadinessSummary = () => {
  const { reviewInbox: inbox } = useViewModel(HomePageVM);
  const number = createMemo(() => new Intl.NumberFormat(getLocale()));
  const visibleSummary = () => {
    const summary = inbox.mergeSummary;
    return summary?.total || inbox.mergeStatusFilter ? summary : null;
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
              aria-pressed={inbox.mergeStatusFilter === null}
              onClick={() => inbox.setMergeStatusFilter(null)}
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
                  aria-pressed={inbox.mergeStatusFilter === status}
                  disabled={
                    summary().counts[status] === 0 &&
                    inbox.mergeStatusFilter !== status
                  }
                  onClick={() => inbox.setMergeStatusFilter(status)}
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
          {(inbox.query.hasNextPage || inbox.resultQuery.hasNextPage) && (
            <span class="home-merge-partial">
              {t('home.mergeSummary.loaded')}
            </span>
          )}
        </div>
      )}
    </Show>
  );
};
