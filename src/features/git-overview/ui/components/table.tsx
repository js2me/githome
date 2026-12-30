import { useViewModel } from 'mobx-view-model-solid';
import { createEffect, For, onCleanup, onMount, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ArrowDown, ArrowUp, Magnifier } from '@/shared/lib/solid/icons';
import {
  columns,
  filterLabels,
  filters,
  matchesFilter,
  type SortColumn,
} from '../../model/list';
import { GitOverviewVM } from '../../model/vm';
import { CheckoutRow } from './checkout-row';

export function CheckoutTable() {
  const model = useViewModel(GitOverviewVM);
  let list!: HTMLDivElement;
  onMount(() => {
    const position = model.position;
    const pageScroll = () => {
      position.page = window.scrollY;
    };
    const frame = requestAnimationFrame(() => {
      const table = list.querySelector('.git-table-wrap');
      if (table && position.table) table.scrollTop = position.table;
      if (position.page) window.scrollTo(0, position.page);
      const files = position.files;
      if (
        files &&
        (!files.inspector || !model.inspected) &&
        !document.querySelector('dialog:modal')
      ) {
        const row = table?.querySelector(
          `[data-git-row="${CSS.escape(files.id)}"]`,
        );
        const button = row?.querySelector<HTMLButtonElement>(
          '.git-shortcuts button:enabled',
        );
        const target = button?.getClientRects().length
          ? button
          : (row?.querySelector<HTMLElement>('[data-git-detail]') ??
            list.querySelector('input'));
        target?.focus({ preventScroll: true });
      }
      position.files = undefined;
      window.addEventListener('scroll', pageScroll);
    });
    onCleanup(() => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', pageScroll);
    });
  });
  return (
    <div class="git-list" ref={list}>
      <div class="git-tools">
        <div class="git-filters">
          <For each={filters}>
            {(filter) => (
              <button
                type="button"
                aria-pressed={model.category === filter}
                data-git-filter={filter}
                onClick={() => model.setFilter(model.filter, filter)}
              >
                {t(filterLabels[filter])}
                <span class="git-total">
                  {
                    model.matches.filter((row) => matchesFilter(row, filter))
                      .length
                  }
                </span>
              </button>
            )}
          </For>
        </div>
        <label class="git-search">
          <Magnifier className="size-4" aria-hidden="true" />
          <input
            type="search"
            class="gh-input"
            aria-label={t('sync.search')}
            placeholder={t('sync.search')}
            value={model.filter}
            onInput={(e) => model.setFilter(e.currentTarget.value)}
          />
        </label>
      </div>
      <Show
        when={model.visible.length}
        fallback={
          <div class="git-empty">
            <p>{t('palette.noResults')}</p>
            <button
              type="button"
              class="gh-btn"
              onClick={() => model.setFilter('', 'all')}
            >
              {t('pipelines.clearFilters')}
            </button>
          </div>
        }
      >
        <div
          class="git-table-wrap"
          onScroll={(event) => {
            model.position.table = event.currentTarget.scrollTop;
          }}
        >
          <table class="git-table" aria-label={t('sync.title')}>
            <thead>
              <tr>
                <th class="git-check" scope="col">
                  <input
                    type="checkbox"
                    aria-label={t('sync.selectAll')}
                    checked={model.chosen.length === model.visible.length}
                    ref={(checkbox) =>
                      createEffect(() => {
                        checkbox.indeterminate =
                          model.chosen.length > 0 &&
                          model.chosen.length < model.visible.length;
                      })
                    }
                    onChange={(event) =>
                      model.selectAll(event.currentTarget.checked)
                    }
                  />
                </th>
                <For each={Object.keys(columns) as SortColumn[]}>
                  {(column) => {
                    const active = () => model.order?.column === column;
                    return (
                      <th
                        scope="col"
                        class={`git-col-${column}`}
                        aria-sort={
                          active()
                            ? model.order?.descending
                              ? 'descending'
                              : 'ascending'
                            : undefined
                        }
                      >
                        <button
                          type="button"
                          onClick={() => model.sort(column)}
                          title={t(columns[column])}
                        >
                          {t(columns[column])}
                          {active() &&
                            (model.order?.descending ? (
                              <ArrowDown aria-hidden="true" />
                            ) : (
                              <ArrowUp aria-hidden="true" />
                            ))}
                        </button>
                      </th>
                    );
                  }}
                </For>
                <th scope="col" class="git-shortcuts">
                  <span class="sr-only">{t('localCopies.openFiles')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <For each={model.visible}>
                {(row) => <CheckoutRow row={row} />}
              </For>
            </tbody>
          </table>
        </div>
      </Show>
    </div>
  );
}
