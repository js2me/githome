import { withViewModel } from 'mobx-view-model-solid';
import { createSignal, For, Show } from 'solid-js';
import { ManageMergeRequest } from '@/features/manage-merge-request/ui';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import {
  CodePullRequest,
  ListCheck,
  Magnifier,
  Plus,
  Xmark,
} from '@/shared/lib/solid/icons';
import { LoadMoreSentinel } from '@/shared/ui/load-more-sentinel/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { MR_FILTERS } from '../model/mr-list';
import { MergeRequestsPageVM } from '../model/vm';
import { AuthorFilter } from './components/author-filter';
import { BulkToolbar } from './components/bulk-toolbar';
import { FilterSummary } from './components/filters/summary';
import { FilterTrigger } from './components/filters/trigger';
import { MergeRequestListRows } from './components/merge-request-list';
export const MergeRequestsPage = withViewModel(
  MergeRequestsPageVM,
  ({ model }) => {
    const [creating, setCreating] = createSignal(false);
    const scope = () => {
      const project = model.selectedProject;
      const connection = model.globals.stores.settings.activeConnection;
      return project && connection && (model.canCreate || creating())
        ? { project, connection }
        : null;
    };
    return (
      <Show when={model.mrList} keyed>
        {(mrList) => {
          const filtered = () =>
            Boolean(
              mrList.appliedSearch ||
                mrList.appliedAuthor ||
                mrList.filterChips.length,
            );

          return (
            <section
              ref={(element) =>
                bindElement(element, () => mrList.keyboard.root)
              }
              class="w-full min-w-0"
              aria-labelledby="mr-list-heading"
            >
              <h2 id="mr-list-heading" class="sr-only">
                {t('common.mergeRequests')}
              </h2>

              <div
                class="@container/mr glass-panel rounded-lg [touch-action:pan-y_pinch-zoom]"
                data-workspace-swipe-ignore
                oncapture:click={mrList.swipe.onClickCapture}
                onPointerCancel={mrList.swipe.onPointerCancel}
                onPointerDown={mrList.swipe.onPointerDown}
                onPointerMove={mrList.swipe.onPointerMove}
                onPointerUp={mrList.swipe.onPointerUp}
              >
                <div class="flex flex-wrap items-center justify-between gap-2 border-[var(--glass-border)] border-b p-2.5 sm:p-3">
                  <div
                    class="flex w-full min-w-0 max-w-full gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [touch-action:pan-y_pinch-zoom] min-[440px]:w-auto"
                    role="group"
                    aria-label={t('review.mergeRequestFilters')}
                  >
                    <For each={MR_FILTERS}>
                      {({ id, labelKey }) => (
                        <button
                          class={cn(
                            'min-h-11 shrink-0 cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-2 font-semibold text-sm transition-colors focus-visible:-outline-offset-2 sm:min-h-0 sm:px-3',
                            mrList.activeFilter.id === id
                              ? 'bg-[var(--glass-selected)] text-[var(--glass-accent)]'
                              : 'text-fg-muted hover:bg-[var(--glass-hover)] hover:text-fg-default',
                          )}
                          type="button"
                          data-mr-list-filter={id}
                          aria-pressed={mrList.activeFilter.id === id}
                          ref={(element) =>
                            bindElement(element, () =>
                              mrList.activeFilter.id === id
                                ? mrList.swipe.revealFilter
                                : undefined,
                            )
                          }
                          onClick={() => mrList.setFilter(id)}
                        >
                          {t(labelKey)}
                          <Show when={mrList.getFilterCount(id)?.toString()}>
                            {(count) => (
                              <span
                                data-mr-list-count
                                class="ml-1.5 rounded-md bg-[var(--glass-control)] px-1.5 py-0.5 text-xs tabular-nums"
                              >
                                {count()}
                              </span>
                            )}
                          </Show>
                        </button>
                      )}
                    </For>
                  </div>
                  <div class="flex min-w-0 flex-[1_1_26rem] flex-wrap items-center justify-end gap-2">
                    <form
                      role="search"
                      class="relative mr-list-search flex min-w-0 @4xl/mr:max-w-72 flex-[1_1_9rem] items-center"
                      onSubmit={(event) => {
                        event.preventDefault();
                        mrList.applySearch();
                      }}
                    >
                      <Magnifier
                        width={16}
                        height={16}
                        className="pointer-events-none absolute left-3 text-fg-muted"
                        aria-hidden="true"
                      />
                      <input
                        class="gh-input h-9 pl-9 [@media(pointer:coarse)]:h-10"
                        classList={{ 'pr-9': !!mrList.searchText }}
                        type="text"
                        inputMode="search"
                        aria-label={t(
                          'review.searchMergeRequestsByTitleOrNumber',
                        )}
                        placeholder={t('review.titleOrNumber')}
                        value={mrList.searchText}
                        onInput={(event) =>
                          mrList.setSearchText(event.target.value)
                        }
                      />
                      <span class="mr-list-compact-search" aria-hidden="true">
                        {t('analytics.search')}
                      </span>
                      {mrList.searchText && (
                        <button
                          type="button"
                          aria-label={t('review.clearSearch')}
                          class="absolute right-1 grid size-8 cursor-pointer place-items-center rounded-lg text-fg-muted hover:bg-[var(--glass-hover)] hover:text-fg-default"
                          onClick={() => mrList.setSearchText('')}
                        >
                          <Xmark width={14} height={14} aria-hidden="true" />
                        </button>
                      )}
                    </form>
                    <div class="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-2">
                      {mrList.activeFilter.id !== 'mine' && <AuthorFilter />}
                      <FilterTrigger />
                      {model.bulk.available && (
                        <button
                          type="button"
                          class="gh-btn h-9 shrink-0 px-2.5 aria-pressed:bg-brand-tint [@media(pointer:coarse)]:h-10"
                          aria-label={t('mrBulk.title')}
                          title={t('mrBulk.title')}
                          data-bulk-toggle
                          aria-pressed={model.bulk.active}
                          onClick={model.bulk.toggleMode}
                        >
                          <ListCheck aria-hidden="true" />
                          <span class="@5xl/mr:inline hidden">
                            {t('mrBulk.toggle')}
                          </span>
                        </button>
                      )}
                      <Show when={scope()}>
                        {(context) => (
                          <>
                            <button
                              class="gh-btn gh-btn-primary h-9 shrink-0 px-2.5 [@media(pointer:coarse)]:h-10"
                              aria-label={t('mrManage.create')}
                              title={t('mrManage.create')}
                              type="button"
                              onClick={() => setCreating(true)}
                            >
                              <Plus aria-hidden="true" />
                              <span class="@xs/mr:inline hidden">
                                {t('mrManage.create')}
                              </span>
                            </button>
                            <Show when={creating()}>
                              <ManageMergeRequest
                                action="create"
                                initialSourceBranch={
                                  model.initialBranches.source
                                }
                                initialTargetBranch={
                                  model.initialBranches.target
                                }
                                connection={context().connection}
                                project={context().project}
                                onClose={() => setCreating(false)}
                              />
                            </Show>
                          </>
                        )}
                      </Show>
                    </div>
                  </div>
                  <FilterSummary />
                </div>
                {model.bulk.active && <BulkToolbar />}

                {mrList.isLoading && (
                  <p
                    role="status"
                    class="p-8 text-center text-fg-muted text-sm"
                  >
                    {t('review.loadingMergeRequests')}
                  </p>
                )}

                {mrList.notCached && (
                  <StatusMessage className="m-4">
                    {t('connection.notSaved')}
                  </StatusMessage>
                )}

                {mrList.showEmptyListMessage && (
                  <div
                    role="status"
                    class="grid justify-items-center gap-3 px-5 py-12 text-center"
                  >
                    <span
                      class="grid size-11 place-items-center rounded-md bg-[var(--glass-control)] text-fg-muted"
                      aria-hidden="true"
                    >
                      {filtered() ? <Magnifier /> : <CodePullRequest />}
                    </span>
                    <p class="font-semibold text-sm">
                      {filtered()
                        ? t('review.noResultsMatchYourSearch')
                        : t(mrList.activeFilter.emptyKey)}
                    </p>
                    {filtered() && (
                      <button
                        class="gh-btn"
                        type="button"
                        onClick={mrList.resetSearch}
                      >
                        {mrList.filterChips.length || mrList.appliedAuthor
                          ? t('mrFilters.resetAll')
                          : t('review.resetSearch')}
                      </button>
                    )}
                  </div>
                )}

                {mrList.showList && (
                  <ul
                    data-mr-list-rows
                    class="m-0 list-none divide-y divide-[var(--glass-border)] overflow-hidden rounded-b-lg p-0 [&>li>button]:scroll-mt-[var(--workbench-header-height)]"
                  >
                    {mrList.pages.map((page) => (
                      <MergeRequestListRows
                        projectId={model.projectId}
                        project={model.selectedProject}
                        mergeRequests={page.items}
                        selectedMergeRequestIid={mrList.selectedMergeRequestIid}
                        onSelect={mrList.openMergeRequest}
                      />
                    ))}
                  </ul>
                )}

                {mrList.showLoadError && (
                  <div role="alert" class="px-4 pb-4">
                    <StatusMessage error>
                      <span>
                        {t('review.couldNotLoadTheList')} {mrList.errorMessage}
                      </span>
                      <button
                        class="glass-control ml-3 rounded-lg px-2.5 py-1"
                        type="button"
                        onClick={mrList.retry}
                      >
                        {t('common.retry')}
                      </button>
                    </StatusMessage>
                  </div>
                )}

                {mrList.showList &&
                  mrList.canLoadMore &&
                  !mrList.showLoadError && (
                    <LoadMoreSentinel
                      disabled={mrList.isFetching}
                      onLoadMore={mrList.loadMore}
                    />
                  )}
                {mrList.isFetchingNextPage && (
                  <p
                    role="status"
                    class="px-4 py-3 text-center text-fg-muted text-sm"
                  >
                    {t('review.loadingMoreMergeRequests')}
                  </p>
                )}
              </div>
            </section>
          );
        }}
      </Show>
    );
  },
);
