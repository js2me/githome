import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { type Filter, filters } from '../../model/list';
import { LabelsVM } from '../../model/vm';
import { LabelRow } from './row';

export function LabelList() {
  const model = useViewModel(LabelsVM);
  const total = () => model.report?.items.length ?? 0;
  return (
    <div class="label-list">
      <div class="label-toolbar">
        <input
          type="search"
          name="label-search"
          class="gh-input"
          placeholder={t('resourceLabels.search')}
          aria-label={t('resourceLabels.search')}
          autocomplete="off"
          value={model.query}
          onInput={(event) => model.search(event.currentTarget.value)}
        />
        <select
          class="gh-input"
          aria-label={t('resourceLabels.filter')}
          name="label-filter"
          onChange={(event) =>
            model.search(model.query, event.currentTarget.value as Filter)
          }
        >
          <For
            each={filters.filter(
              (filter) =>
                filter !== 'priority' || model.scope.kind === 'projects',
            )}
          >
            {(filter) => (
              <option value={filter} selected={model.filter === filter}>
                {t(`resourceLabels.${filter}`)}
              </option>
            )}
          </For>
        </select>
        <output class="gh-hint tabular-nums" aria-live="polite">
          {model.results.length} / {total()}
        </output>
      </div>
      <div class="label-results">
        <For
          each={model.visible}
          fallback={
            <div class="gh-hint flex flex-wrap items-center justify-center gap-2 py-8">
              {t(total() ? 'resourceLabels.noMatch' : 'resourceLabels.empty')}
              {total() > 0 && (
                <button
                  type="button"
                  class="gh-btn gh-btn-sm"
                  onClick={() => model.search('', 'all')}
                >
                  {t('resourceLabels.clear')}
                </button>
              )}
            </div>
          }
        >
          {(item) => <LabelRow item={item} />}
        </For>
        <Show when={model.limit < model.results.length}>
          <button type="button" class="gh-btn mt-2 w-full" onClick={model.more}>
            {t('resourceLabels.more')}
          </button>
        </Show>
      </div>
    </div>
  );
}
