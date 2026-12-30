import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Pencil, Plus } from '@/shared/lib/solid/icons';
import { TimeTrackingVM } from '../../model/vm';
import { EntryRow } from './entry';

export function TimeReportView() {
  const model = useViewModel(TimeTrackingVM);
  const disabled = () => model.busy || !model.online || model.blocked;
  return (
    <Show when={model.report}>
      {(report) => (
        <>
          <div class="mr-time-tools">
            <Show when={report().canLog}>
              <button
                class="gh-btn gh-btn-primary"
                type="button"
                disabled={disabled()}
                data-time-action="log"
                onClick={() => model.begin('log')}
              >
                <Plus aria-hidden="true" />
                {t('mrTime.log')}
              </button>
            </Show>
            <Show when={report().canManage}>
              <button
                class="gh-btn"
                type="button"
                disabled={disabled()}
                data-time-action="estimate"
                onClick={() => model.begin('estimate')}
              >
                <Pencil aria-hidden="true" />
                {t('issues.estimate')}
              </button>
            </Show>
          </div>
          <Show
            when={report().entries}
            fallback={<p class="gh-hint">{t('mrTime.noReport')}</p>}
          >
            {(entries) => (
              <>
                <Show when={entries().length > 5 || report().next}>
                  <input
                    type="search"
                    class="gh-input"
                    aria-label={t('mrTime.filter')}
                    placeholder={t('mrTime.filter')}
                    value={model.query}
                    onInput={(event) => {
                      model.query = event.currentTarget.value;
                    }}
                    data-time-query
                  />
                  <Show when={report().next}>
                    <p class="gh-hint">
                      {t('mrTime.loaded', { count: entries().length })}
                    </p>
                  </Show>
                </Show>
                <ul class="mr-time-entries" data-time-list>
                  <For
                    each={model.filtered}
                    fallback={
                      <li class="gh-hint py-4 text-center" role="status">
                        {t(
                          model.query.trim()
                            ? 'palette.noResults'
                            : 'mrTime.none',
                        )}
                      </li>
                    }
                  >
                    {(item) => (
                      <li>
                        <EntryRow entry={item} />
                      </li>
                    )}
                  </For>
                </ul>
                <Show when={report().next}>
                  <button
                    type="button"
                    class="gh-btn w-full"
                    disabled={disabled()}
                    data-time-more
                    onClick={() => void model.load(true)}
                  >
                    {t('mrTime.more')}
                  </button>
                </Show>
              </>
            )}
          </Show>
          <Show when={report().canManage}>
            <div class="mr-time-removals mr-time-tools">
              <Show when={report().stats.time_estimate > 0}>
                <button
                  class="gh-btn gh-btn-quiet gh-btn-sm"
                  type="button"
                  data-time-action="resetEstimate"
                  disabled={disabled()}
                  onClick={() => model.begin('resetEstimate')}
                >
                  {t('mrTime.resetEstimate')}
                </button>
              </Show>
              <Show
                when={
                  report().stats.total_time_spent > 0 ||
                  report().entries?.length
                }
              >
                <button
                  class="gh-btn gh-btn-quiet gh-btn-sm"
                  type="button"
                  data-time-action="resetSpent"
                  disabled={disabled()}
                  onClick={() => model.begin('resetSpent')}
                >
                  {t('mrTime.resetSpent')}
                </button>
              </Show>
            </div>
          </Show>
        </>
      )}
    </Show>
  );
}
