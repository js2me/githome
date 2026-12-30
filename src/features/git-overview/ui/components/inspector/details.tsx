import { useViewModel } from 'mobx-view-model-solid';
import { createEffect, onCleanup, Show } from 'solid-js';
import { checkoutLabel } from '@/features/local-copies/model/context';
import { t } from '@/shared/lib/i18n';
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowsRotateRight,
  CodeFork,
  FolderOpen,
  Xmark,
} from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { canFetch, copyName, timeLabel } from '../../../model/list';
import { canPull, trackingRemote } from '../../../model/overview';
import { GitOverviewVM } from '../../../model/vm';
import { LocalBranches } from './branches';
import { LocalCommits } from './commits';

export function CheckoutDetails() {
  const model = useViewModel(GitOverviewVM);
  let dialog!: HTMLDialogElement;
  const compact = window.matchMedia('(width < 1080px)');
  let currentId: string | null = null;
  let trigger = '[data-git-detail]';
  const close = () => model.inspect(null);
  const update = () => {
    const id = model.inspectedId;
    if (!id) {
      const restore =
        currentId &&
        (dialog.contains(document.activeElement) ||
          document.activeElement === document.body ||
          !dialog.open);
      if (dialog.open) dialog.close();
      if (restore && currentId) {
        const row = document.querySelector(
          `[data-git-row="${CSS.escape(currentId)}"]`,
        );
        const target =
          row?.querySelector<HTMLButtonElement>(`${trigger}:enabled`) ??
          row?.querySelector<HTMLButtonElement>('[data-git-detail]') ??
          document.querySelector<HTMLInputElement>('.git-search input');
        target?.focus({ preventScroll: true });
      }
      currentId = null;
      return;
    }
    if (
      model.pending ||
      model.picker.matches.length ||
      model.comparison.request
    )
      return;
    const changed = currentId !== id;
    currentId = id;
    if (changed)
      trigger =
        model.position.trigger === 'branches'
          ? '.git-branch-link'
          : '[data-git-detail]';
    if (dialog.open && compact.matches !== dialog.matches(':modal'))
      dialog.close();
    if (!dialog.open) {
      if (compact.matches) dialog.showModal();
      else dialog.show();
    }
    if (changed)
      queueMicrotask(() => {
        if (!dialog.open || model.inspectedId !== id || model.pending) return;
        const position = model.position;
        dialog.scrollTop = position.dialog;
        dialog
          .querySelector('.git-detail-content')
          ?.scrollTo(0, position.content);
        const files = position.files;
        const target =
          files?.inspector && files.id === id
            ? dialog.querySelector<HTMLElement>('[data-git-files]')
            : null;
        if (files?.inspector) position.files = undefined;
        (
          target ?? dialog.querySelector<HTMLElement>('#git-detail-title')
        )?.focus({ preventScroll: true });
      });
  };
  createEffect(update);
  compact.addEventListener('change', update);
  onCleanup(() => compact.removeEventListener('change', update));
  return (
    <dialog
      ref={dialog}
      id="git-inspector"
      class="git-inspector"
      aria-labelledby="git-detail-title"
      onScroll={() => {
        model.position.dialog = dialog.scrollTop;
      }}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClose={() => {
        if (!dialog.open) close();
      }}
      onKeyDown={(e) => {
        if (
          e.key === 'Escape' &&
          !e.defaultPrevented &&
          !e.isComposing &&
          !dialog.matches(':modal')
        )
          close();
      }}
    >
      <Show when={model.inspected}>
        {(row) => {
          const state = () => row().snapshot;
          const branch = () => state()?.checkout;
          const tracking = () => branch()?.tracking;
          return (
            <>
              <div class="git-detail-top">
                <header>
                  <h2
                    class="truncate"
                    id="git-detail-title"
                    tabIndex={-1}
                    title={row().entry.path}
                  >
                    {copyName(row().entry.path).name}
                  </h2>
                  <button
                    type="button"
                    class="gh-btn gh-btn-icon gh-btn-quiet"
                    onClick={close}
                    aria-label={t('common.close')}
                  >
                    <Xmark aria-hidden="true" />
                  </button>
                </header>
                <div class="git-path">
                  <span title={row().entry.path}>{row().entry.path}</span>
                  <CopyButton
                    iconOnly
                    value={row().entry.path}
                    label={t('sync.copyPath')}
                    className="gh-btn gh-btn-sm gh-btn-icon gh-btn-quiet"
                  />
                </div>
                <Show when={branch()}>
                  {(checkout) => (
                    <div class="git-refs">
                      <CodeFork
                        className="size-4 shrink-0"
                        aria-hidden="true"
                      />
                      <code>
                        {checkoutLabel(checkout().branch, checkout().head)}
                      </code>
                      <Show when={tracking()}>
                        {(track) => (
                          <>
                            <ArrowRight
                              className="size-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            <code>
                              {track().remote}/{track().branch}
                            </code>
                          </>
                        )}
                      </Show>
                    </div>
                  )}
                </Show>
                <div class="git-detail-actions">
                  {state() && (
                    <button
                      type="button"
                      data-git-files
                      class="gh-btn gh-btn-sm"
                      onClick={() => model.openFiles(row(), true)}
                    >
                      <FolderOpen aria-hidden="true" />
                      {t('common.files')}
                    </button>
                  )}
                  {canFetch(row()) && (
                    <button
                      type="button"
                      class="gh-btn gh-btn-sm"
                      disabled={model.busy}
                      title={t('sync.hint')}
                      onClick={() => void model.run([row()])}
                    >
                      <ArrowsRotateRight aria-hidden="true" />
                      {t('sync.fetch')}
                    </button>
                  )}
                  {canPull(row()) && (
                    <button
                      type="button"
                      class="gh-btn gh-btn-primary gh-btn-sm"
                      disabled={model.busy}
                      onClick={() => model.reviewBatch([row()])}
                    >
                      <ArrowDownToLine aria-hidden="true" />
                      {t('sync.pull')}
                    </button>
                  )}
                </div>
              </div>
              <div
                class="git-detail-content"
                onScroll={(event) => {
                  model.position.content = event.currentTarget.scrollTop;
                }}
              >
                {model.error && !row().error && (
                  <p class="gh-error mb-3" role="alert">
                    {model.error}
                  </p>
                )}
                {row().error && (
                  <div class="git-detail-warning">
                    <p class="gh-error" role="alert">
                      {row().error}
                    </p>
                    <button
                      type="button"
                      class="gh-btn gh-btn-sm mt-2"
                      disabled={model.busy}
                      onClick={() => void model.run()}
                    >
                      {t('sync.scan')}
                    </button>
                  </div>
                )}
                {tracking() && !trackingRemote(branch()!) && (
                  <p class="git-detail-warning">
                    {t('sync.checkRemote', { remote: tracking()!.remote })}
                  </p>
                )}
                {state()?.dirty && (
                  <p class="git-detail-warning">{t('sync.dirty')}</p>
                )}
                <Show when={state()}>
                  <div class="git-filters">
                    <button
                      type="button"
                      aria-pressed={model.section === 'commits'}
                      onClick={() => {
                        model.section = 'commits';
                      }}
                    >
                      {t('workbench.commits')}
                    </button>
                    <button
                      type="button"
                      aria-pressed={model.section === 'branches'}
                      disabled={!branch()?.head}
                      onClick={() => {
                        model.section = 'branches';
                      }}
                    >
                      {t('sync.branches')}
                      <span class="git-total">{state()?.branches.length}</span>
                    </button>
                  </div>
                  <Show when={row().entry.id} keyed>
                    <Show
                      when={model.section === 'branches' && branch()?.head}
                      fallback={<LocalCommits />}
                    >
                      <LocalBranches />
                    </Show>
                  </Show>
                </Show>
              </div>
              <footer class="git-detail-bottom">
                <span class="gh-hint">
                  {row().fetched
                    ? t('sync.checkedAt', { time: timeLabel(row().fetched!) })
                    : t('sync.cached')}
                </span>
                {model.canForget && (
                  <button
                    type="button"
                    class="gh-btn gh-btn-sm gh-btn-quiet"
                    disabled={model.busy}
                    onClick={() =>
                      model.confirm({ kind: 'forget', row: row() })
                    }
                  >
                    {t('localCopies.forget')}
                  </button>
                )}
              </footer>
            </>
          );
        }}
      </Show>
    </dialog>
  );
}
