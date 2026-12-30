import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { getLocale, t } from '@/shared/lib/i18n';
import { ChevronRight, Magnifier } from '@/shared/lib/solid/icons';
import { filters, orders } from '../../model/directory';
import { ForksVM } from '../../model/vm';

export function ForkList() {
  const model = useViewModel(ForksVM);
  const list = model.directory;
  return (
    <section class="grid min-w-0 gap-2">
      <h3 class="font-semibold">{t('forks.visible')}</h3>
      <div class="flex min-w-0 flex-wrap gap-2">
        <label class="relative min-w-0 flex-[2_1_11rem]">
          <Magnifier
            className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-fg-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            name="fork-search"
            class="gh-input h-9 ps-8 text-[13px]"
            aria-label={t('forks.search')}
            placeholder={t('forks.search')}
            autocomplete="off"
            value={list.search}
            onInput={(event) =>
              list.change('search', event.currentTarget.value)
            }
          />
        </label>
        <select
          class="gh-input h-9 min-w-0 flex-[1_1_7rem] text-[13px]"
          name="fork-filter"
          aria-label={t('forks.filter')}
          value={list.filter}
          onChange={(event) => list.change('filter', event.currentTarget.value)}
        >
          <For each={filters}>
            {(filter) => <option value={filter}>{t(`forks.${filter}`)}</option>}
          </For>
        </select>
        <select
          class="gh-input h-9 min-w-0 flex-[1_1_8.5rem] text-[13px]"
          name="fork-order"
          aria-label={t('forks.sort')}
          value={list.order}
          onChange={(event) => list.change('order', event.currentTarget.value)}
        >
          <For each={orders}>
            {(order) => <option value={order}>{t(`forks.${order}`)}</option>}
          </For>
        </select>
      </div>
      <Show when={list.items.length}>
        <ul class="grid min-w-0 divide-y divide-border-subtle">
          <For each={list.items}>
            {(item) => (
              <li class="min-w-0">
                <button
                  type="button"
                  class="resource-action w-full"
                  data-fork-id={item.id}
                  onClick={() => model.open(item)}
                >
                  <span class="grid min-w-0 gap-1">
                    <span class="font-semibold text-[var(--glass-accent)]">
                      {item.fullPath}
                    </span>
                    <span class="gh-hint flex flex-wrap items-center gap-x-3 gap-y-1">
                      {item.visibility && (
                        <span>
                          {t(
                            item.visibility === 'private'
                              ? 'group.visibilityPrivate'
                              : item.visibility === 'public'
                                ? 'group.visibilityPublic'
                                : 'group.visibilityInternal',
                          )}
                        </span>
                      )}
                      {item.archived && <span>{t('forks.archived')}</span>}
                      {item.status === 'failed' && (
                        <span class="text-danger-fg">
                          {t('forks.failedImport')}
                        </span>
                      )}
                      {item.status &&
                        ['scheduled', 'started'].includes(item.status) && (
                          <span>{t('forks.importing')}</span>
                        )}
                      {item.lastActivity && (
                        <time
                          dateTime={item.lastActivity}
                          title={t('forks.last_activity_at')}
                        >
                          {new Date(item.lastActivity).toLocaleDateString(
                            getLocale(),
                            { month: 'short', day: 'numeric', year: 'numeric' },
                          )}
                        </time>
                      )}
                      {item.stars != null && (
                        <span
                          aria-label={t('forks.stars', { stars: item.stars })}
                        >
                          ★ {item.stars}
                        </span>
                      )}
                    </span>
                  </span>
                  <ChevronRight aria-hidden="true" className="ms-auto" />
                </button>
              </li>
            )}
          </For>
        </ul>
      </Show>
      {list.loading && (
        <p class="gh-hint" role="status">
          {t('common.loading')}
        </p>
      )}
      {!list.loading && !list.items.length && !list.failed && (
        <p class="gh-hint py-2" role="status">
          {t(
            list.search || list.filter !== 'all'
              ? 'management.noResults'
              : 'forks.empty',
          )}
        </p>
      )}
      {list.failed && (
        <p class="gh-error" role="alert">
          {t('forks.listFailed')}
        </p>
      )}
      {(list.more || list.failed) && (
        <button
          type="button"
          class="gh-btn gh-btn-sm justify-self-start"
          disabled={list.loading || !model.online}
          data-fork-more
          onClick={list.load}
        >
          {t(list.failed ? 'common.retry' : 'forge.loadMore')}
        </button>
      )}
    </section>
  );
}
