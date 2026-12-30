import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import {
  ArrowDownToLine,
  ArrowRightArrowLeft,
  Magnifier,
  Plus,
  TrashBin,
} from '@/shared/lib/solid/icons';
import { preferredBranchIndex } from '../../../../model/remote/branches';
import { canDelete } from '../../../../model/remote/repository';
import { FilesPageVM } from '../../../../model/vm';
import { BranchRow } from './row';
import './branches.css';

export const Branches = () => {
  const model = useViewModel(FilesPageVM);
  const ops = model.operations;
  const browser = ops.browser!;
  const rows = createMemo(() => browser.list(model.branchOptions));
  const removable = createMemo(() =>
    model.branchOptions.filter(
      (branch) => branch.merged && canDelete(branch, model.defaultBranch),
    ),
  );
  const restore = (node: HTMLDivElement) =>
    queueMicrotask(() => {
      node.scrollTop = browser.scroll;
    });
  return (
    <>
      <div class="repository-branches-controls">
        <div class="relative min-w-0 flex-1">
          <Magnifier
            className="absolute start-2.5 top-2.5 text-fg-muted"
            aria-hidden="true"
          />
          <input
            class="gh-input ps-8!"
            type="search"
            data-initial-focus
            aria-label={t('files.filter')}
            placeholder={t('files.filter')}
            value={browser.search}
            onInput={(e) => browser.setSearch(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.isComposing && rows().length) {
                e.preventDefault();
                const branch =
                  rows()[preferredBranchIndex(rows(), browser.search)];
                ops.close();
                model.selectBranch(branch.name);
              }
            }}
          />
        </div>
        <button
          type="button"
          class="gh-btn"
          onClick={() => ops.open('compare')}
        >
          <ArrowRightArrowLeft aria-hidden="true" />
          {t('files.compare')}
        </button>
        <Show when={ops.writableProject}>
          <button
            type="button"
            class="gh-btn gh-btn-primary"
            onClick={() => ops.open('newBranch')}
            disabled={!model.ref}
          >
            <Plus aria-hidden="true" />
            {t('files.newBranch')}
          </button>
        </Show>
      </div>
      <div class="repository-branches-filters">
        <div class="flex flex-wrap items-center gap-1">
          <For each={['all', 'protected', 'merged'] as const}>
            {(filter) => (
              <button
                type="button"
                class="gh-btn gh-btn-quiet gh-btn-sm"
                aria-pressed={browser.filter === filter}
                onClick={() => browser.setFilter(filter)}
              >
                {t(
                  filter === 'all'
                    ? 'files.allBranches'
                    : filter === 'protected'
                      ? 'files.protectedBranches'
                      : 'files.mergedBranches',
                )}
              </button>
            )}
          </For>
        </div>
        <select
          class="gh-input"
          aria-label={t('files.sortBranches')}
          value={browser.recent ? 'recent' : 'name'}
          onChange={(e) =>
            browser.setRecent(e.currentTarget.value === 'recent')
          }
        >
          <option value="recent">{t('files.recent')}</option>
          <option value="name">{t('files.byName')}</option>
        </select>
      </div>
      <div
        class="repository-branches-list"
        ref={restore}
        onScroll={(event) => {
          browser.scroll = event.currentTarget.scrollTop;
        }}
      >
        <Show when={model.branchesQuery.isFetching}>
          <p class="gh-hint p-4" role="status">
            {t('files.loadingBranches')}
          </p>
        </Show>
        <Show when={model.branchesStatus}>
          {(status) => (
            <div
              role="alert"
              class="gh-error flex flex-wrap items-center gap-2 p-4"
            >
              {status().message}
              <button
                type="button"
                class="gh-btn gh-btn-sm"
                onClick={() => void model.branchesQuery.refetch()}
              >
                {t('common.retry')}
              </button>
            </div>
          )}
        </Show>
        <For
          each={rows()}
          fallback={
            !model.branchesQuery.isFetching &&
            !model.branchesStatus && (
              <p class="gh-hint p-6 text-center">
                {t('files.noBranchesFound')}
              </p>
            )
          }
        >
          {(item) => <BranchRow branch={item} />}
        </For>
      </div>
      <footer class="gh-dialog-foot repository-branches-foot">
        <button
          type="button"
          class="gh-btn gh-btn-quiet"
          disabled={!model.ref}
          onClick={() => ops.open('archive')}
        >
          <ArrowDownToLine aria-hidden="true" />
          {t('files.archive')}
        </button>
        <Show when={ops.writableProject && removable().length}>
          <button
            type="button"
            class="gh-btn gh-btn-quiet gh-btn-danger"
            disabled={ops.staleBranches}
            onClick={() => ops.open('removeMerged')}
          >
            <TrashBin aria-hidden="true" />
            {t('files.removeMerged')} ({removable().length})
          </button>
        </Show>
      </footer>
    </>
  );
};
