import { useViewModel } from 'mobx-view-model-solid';
import { createEffect, createUniqueId, For, onCleanup, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { protectFormHistory } from '@/shared/lib/navigation/model/form-history';
import { BranchesDown, Xmark } from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { GitOverviewVM } from '../../../model/vm';
import { CleanupGroup } from './group';
import '../../cleanup.css';

export function CleanupDialog() {
  const model = useViewModel(GitOverviewVM);
  const state = model.cleanup!;
  const title = createUniqueId();
  const opener = document.activeElement;
  const busy = () => state.phase === 'running';
  const reviewing = () => state.phase === 'confirm';
  const back = () => (reviewing() ? state.back() : model.closeCleanup());
  let content!: HTMLDivElement;
  let heading!: HTMLHeadingElement;
  let input: HTMLInputElement | undefined;
  protectFormHistory({
    history: model.globals.history,
    dirty: () => false,
    busy,
    writing: busy,
    close: model.closeCleanup,
    confirm: (leave) => leave(),
  });
  createEffect(() => {
    const phase = state.phase;
    queueMicrotask(() => {
      if (!content?.isConnected) return;
      content.scrollTop = 0;
      if (phase === 'select') input?.focus({ preventScroll: true });
      else heading.focus({ preventScroll: true });
    });
  });
  onCleanup(() =>
    queueMicrotask(() => {
      const fallback =
        document.querySelector<HTMLButtonElement>('[data-git-fetch]');
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
      else fallback?.focus({ preventScroll: true });
    }),
  );
  return (
    <GlassDialog
      className="gh-dialog git-cleanup open:flex open:flex-col"
      ref={(node) => node?.showModal()}
      aria-labelledby={title}
      closeOnBackdrop={false}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy()) back();
      }}
      onClose={model.closeCleanup}
    >
      <header class="gh-dialog-head">
        <h2
          id={title}
          class="gh-dialog-title flex items-center gap-2"
          ref={heading}
          tabindex="-1"
        >
          <BranchesDown
            aria-hidden="true"
            className="size-4 shrink-0 text-fg-muted"
          />
          {t(
            reviewing()
              ? 'sync.cleanupConfirm'
              : state.phase === 'report'
                ? 'sync.cleanupReport'
                : 'sync.cleanupTitle',
          )}
        </h2>
        <button
          type="button"
          class="gh-btn gh-btn-icon gh-btn-quiet"
          aria-label={t('common.close')}
          disabled={busy()}
          onClick={model.closeCleanup}
        >
          <Xmark aria-hidden="true" />
        </button>
      </header>
      <div ref={content} class="gh-dialog-body min-h-0 overflow-auto">
        <Show when={state.filtering}>
          <p class="gh-hint">{t('sync.cleanupHint')}</p>
          <div class="git-cleanup-tools">
            <label class="flex items-center gap-2">
              <input
                type="checkbox"
                ref={(node) => {
                  createEffect(() => {
                    node.indeterminate =
                      state.selectedVisible > 0 &&
                      state.selectedVisible < state.total;
                  });
                }}
                data-cleanup-all
                disabled={!state.total}
                checked={!!state.total && state.selectedVisible === state.total}
                onChange={(event) =>
                  state.toggleVisible(event.currentTarget.checked)
                }
              />
              {t('sync.cleanupVisible', { total: state.total })}
            </label>
            <input
              class="gh-input"
              type="search"
              data-cleanup-search
              placeholder={t('sync.search')}
              aria-label={t('sync.search')}
              value={state.search}
              ref={(node) => {
                input = node;
              }}
              onInput={(event) => state.setSearch(event.currentTarget.value)}
            />
          </div>
        </Show>
        <Show when={reviewing()}>
          <p class="text-sm" data-cleanup-warning>
            {t('sync.cleanupLocal', {
              total: state.total,
              repos: state.plan.length,
            })}
          </p>
        </Show>
        <Show when={state.phase === 'report'}>
          <p role="status" class="font-semibold">
            {t('sync.cleanupResult', {
              removed: state.removed,
              total: state.total,
            })}
          </p>
          {state.removed !== state.total && (
            <p class="gh-hint mt-1">{t('sync.cleanupRetry')}</p>
          )}
        </Show>
        <For
          each={state.visible}
          fallback={<p class="gh-hint py-6">{t('files.noBranchesFound')}</p>}
        >
          {(group) => <CleanupGroup group={group} />}
        </For>
      </div>
      <footer class="gh-dialog-foot">
        <Show when={state.filtering}>
          <span role="status" class="gh-hint git-cleanup-count me-auto">
            {t('sync.selected', { total: state.selected.size })}
            <Show when={state.selected.size > state.selectedVisible}>
              <span data-cleanup-hidden>
                {t('sync.cleanupHidden', {
                  total: state.selected.size - state.selectedVisible,
                })}
              </span>
            </Show>
          </span>
          <button
            type="button"
            class="gh-btn gh-btn-primary"
            disabled={!state.selected.size}
            onClick={state.preview}
            data-cleanup-preview
          >
            {t('sync.cleanupPreview')}
          </button>
        </Show>
        {reviewing() && (
          <>
            <button
              type="button"
              class="gh-btn"
              onClick={state.back}
              data-cleanup-back
            >
              {t('sync.cleanupBack')}
            </button>
            <button
              type="button"
              class="gh-btn gh-btn-danger"
              onClick={() => void model.removeMerged()}
              data-cleanup-confirm
            >
              {t('management.delete')} ({state.total})
            </button>
          </>
        )}
        {busy() && (
          <>
            <span role="status" class="gh-hint me-auto">
              {state.results.size} / {state.total}
            </span>
            <button
              type="button"
              class="gh-btn"
              disabled={state.stopping}
              onClick={state.stop}
              data-cleanup-stop
            >
              {t(state.stopping ? 'sync.cleanupStopping' : 'sync.cleanupStop')}
            </button>
          </>
        )}
        {state.phase === 'report' && (
          <button
            type="button"
            data-cleanup-done
            class="gh-btn"
            onClick={model.closeCleanup}
          >
            {t('common.close')}
          </button>
        )}
      </footer>
    </GlassDialog>
  );
}
