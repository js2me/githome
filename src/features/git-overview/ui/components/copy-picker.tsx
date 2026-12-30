import { useViewModel } from 'mobx-view-model-solid';
import { createEffect, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Xmark } from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { folderLabel } from '../../model/picker/discovery';
import { GitOverviewVM } from '../../model/vm';
import './picker.css';

export function CopyPicker() {
  const { picker } = useViewModel(GitOverviewVM);
  const close = () => picker.dialog.current?.close();
  const title = () => t(picker.local ? 'sync.folders' : 'sync.pick');
  const hidden = () => picker.selected.length - picker.selectedCount;
  return (
    <GlassDialog
      ref={picker.dialog}
      className="gh-dialog git-modal git-picker"
      aria-label={title()}
      onClose={picker.reset}
      closeOnBackdrop={!picker.busy}
      onCancel={(event) => {
        if (picker.busy) {
          event.preventDefault();
          picker.stop();
        }
      }}
    >
      <header class="gh-dialog-head">
        <h2 class="gh-dialog-title" aria-live="polite">
          {title()}
        </h2>
        <button
          type="button"
          class="gh-btn gh-btn-icon gh-btn-quiet"
          aria-label={t('common.close')}
          disabled={picker.busy}
          onClick={close}
        >
          <Xmark aria-hidden="true" />
        </button>
      </header>
      <div class="gh-dialog-body">
        <Show when={picker.source}>
          {(source) => (
            <div class="mb-2 grid min-w-0 gap-1" data-discovery>
              <code class="wrap-anywhere text-xs" dir="ltr">
                {source().root}
              </code>
              <Show when={picker.local}>
                <p class="gh-hint">
                  {t('sync.findNotice', { server: picker.server })}
                </p>
                {source().limited && (
                  <p class="gh-error" role="status">
                    {t('sync.findLimit')}
                  </p>
                )}
                {source().skipped > 0 && (
                  <p class="gh-hint">
                    {t('sync.findSkipped', { count: source().skipped })}
                  </p>
                )}
              </Show>
            </div>
          )}
        </Show>
        <Show when={!picker.local}>
          <p class="mb-3 text-sm">{t('sync.addHint')}</p>
        </Show>
        <Show when={picker.source || picker.matches.length >= 5}>
          <div class="git-picker-tools">
            {picker.matches.length >= 5 && (
              <input
                type="search"
                class="gh-input"
                disabled={picker.disabled}
                value={picker.query}
                aria-label={t('sync.searchFolders')}
                placeholder={t('sync.searchFolders')}
                onInput={(event) => picker.search(event.currentTarget.value)}
                data-discovery-search
              />
            )}
            {!!picker.matches.length && (
              <label>
                <input
                  type="checkbox"
                  disabled={picker.disabled || !picker.selectableRows.length}
                  ref={(input) =>
                    createEffect(() => {
                      input.indeterminate =
                        picker.selectedCount > 0 &&
                        picker.selectedCount < picker.selectableRows.length;
                    })
                  }
                  checked={
                    picker.selectedCount > 0 &&
                    picker.selectedCount === picker.selectableRows.length
                  }
                  onChange={(event) =>
                    picker.selectVisible(event.currentTarget.checked)
                  }
                  data-discovery-all
                />
                {t('sync.selectAll')}
              </label>
            )}
          </div>
        </Show>
        <fieldset disabled={picker.disabled} class="min-w-0">
          <For
            each={picker.visible}
            fallback={
              <p class="gh-hint my-4" role="status">
                {t(
                  picker.matches.length
                    ? 'palette.noResults'
                    : 'sync.findEmpty',
                )}
              </p>
            }
          >
            {(item) => (
              <label class="git-match" data-discovery-id={item.id}>
                <input
                  type="checkbox"
                  disabled={!picker.selectable(item)}
                  checked={picker.checked.has(item.id)}
                  onChange={() => picker.toggle(item.id)}
                />
                <span>
                  <strong class="font-medium" dir="ltr" title={item.path}>
                    {folderLabel(item.path, picker.source?.root)}
                  </strong>
                  <span
                    class={
                      picker.local || item.project ? 'gh-hint' : 'gh-error'
                    }
                  >
                    {item.registered
                      ? t('sync.known')
                      : (item.project?.path ??
                        item.candidate ??
                        t(picker.local ? 'sync.noRemote' : 'sync.notVerified'))}
                  </span>
                </span>
              </label>
            )}
          </For>
        </fieldset>
      </div>
      <footer class="gh-dialog-foot">
        {picker.registered > 0 && (
          <p class="gh-hint w-full" role="status">
            {t('sync.registered', { count: picker.registered })}
          </p>
        )}
        {hidden() > 0 && (
          <p class="gh-hint w-full" role="status">
            {t('sync.hidden', { count: hidden() })}
          </p>
        )}
        {(picker.error || picker.changed || picker.offline) && (
          <p class="gh-error w-full" role="alert">
            {picker.changed
              ? t('localCopies.checkoutChanged')
              : picker.offline
                ? t('connection.offline')
                : picker.error}
          </p>
        )}
        <Show
          when={!picker.busy || !picker.total}
          fallback={
            <>
              <span
                class="gh-hint mr-auto tabular-nums"
                role="status"
                data-discovery-progress
              >
                {picker.stopping
                  ? t('sync.cleanupStopping')
                  : t(
                      picker.local ? 'sync.verifying' : 'sync.registering',
                    )}{' '}
                {picker.completed}/{picker.total}
              </span>
              <button
                type="button"
                class="gh-btn"
                onClick={picker.stop}
                disabled={picker.stopping}
                data-discovery-stop
              >
                {t('common.cancel2')}
              </button>
            </>
          }
        >
          <Show
            when={picker.source && !picker.local}
            fallback={
              <button
                type="button"
                class="gh-btn"
                disabled={picker.busy}
                onClick={close}
              >
                {t('common.cancel')}
              </button>
            }
          >
            <button
              type="button"
              class="gh-btn"
              disabled={picker.busy}
              onClick={picker.back}
              data-discovery-back
            >
              {t('sync.chooseAgain')}
            </button>
          </Show>
          <button
            type="button"
            class="gh-btn gh-btn-primary"
            disabled={!picker.canConfirm}
            data-discovery-confirm={picker.local ? 'verify' : 'save'}
            onClick={(event) => {
              if (event.detail <= 1) void picker.confirm();
            }}
          >
            {picker.busy
              ? t('common.loading')
              : t(picker.local ? 'sync.verify' : 'localCopies.add') +
                ' · ' +
                picker.selected.length}
          </button>
        </Show>
      </footer>
    </GlassDialog>
  );
}
