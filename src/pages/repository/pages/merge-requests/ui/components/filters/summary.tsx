import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Xmark } from '@/shared/lib/solid/icons';
import { MergeRequestsPageVM } from '../../../model/vm';

export function FilterSummary() {
  const list = useViewModel(MergeRequestsPageVM).mrList;
  if (!list) return null;
  return (
    <Show when={list.filterChips.length}>
      <div
        class="flex w-full min-w-0 items-start gap-1.5"
        data-mr-filter-summary
      >
        <div class="mr-filter-chips flex min-w-0 flex-1 items-center gap-1.5">
          <For each={list.filterChips}>
            {(chip) => (
              <button
                class="gh-btn gh-btn-sm @lg/mr:max-w-72 max-w-40 shrink-0 rounded-full bg-[var(--color-canvas-subtle)] focus-visible:-outline-offset-2"
                type="button"
                title={chip.name}
                aria-label={t('mrFilters.clear', { value: chip.name })}
                onClick={() =>
                  list.applyFilters({ ...list.filters, ...chip.clear })
                }
              >
                <span class="truncate">{chip.name}</span>
                <Xmark aria-hidden="true" />
              </button>
            )}
          </For>
        </div>
        <button
          class="gh-btn gh-btn-sm gh-btn-quiet shrink-0"
          type="button"
          onClick={list.resetSearch}
        >
          {t('mrFilters.resetAll')}
        </button>
      </div>
    </Show>
  );
}
