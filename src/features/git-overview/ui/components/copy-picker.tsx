import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Xmark } from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { GitOverviewVM } from '../../model/vm';

export function CopyPicker() {
  const model = useViewModel(GitOverviewVM);
  const picker = model.picker;
  const close = () => picker.dialog.current?.close();
  return (
    <GlassDialog
      ref={picker.dialog}
      className="gh-dialog git-modal"
      aria-label={t('sync.pick')}
      onClose={picker.reset}
      closeOnBackdrop={!picker.busy}
      onCancel={(event) => {
        if (picker.busy) event.preventDefault();
      }}
    >
      <header class="gh-dialog-head">
        <h2 class="gh-dialog-title">{t('sync.pick')}</h2>
        <button
          type="button"
          class="gh-btn gh-btn-icon gh-btn-quiet"
          aria-label={t('common.close')}
          disabled={picker.busy}
          onClick={close}
        >
          <Xmark />
        </button>
      </header>
      <div class="gh-dialog-body">
        <p class="mb-3 text-sm">{t('sync.addHint')}</p>
        <fieldset disabled={picker.busy || model.busy} class="min-w-0">
          <For each={picker.matches}>
            {(item) => (
              <label class="git-match">
                <input
                  type="checkbox"
                  disabled={!item.project}
                  checked={picker.checked.has(item.id)}
                  onChange={() => picker.toggle(item.id)}
                />
                <span>
                  <strong class="font-medium">{item.path}</strong>
                  <span class={item.project ? 'gh-hint' : 'gh-error'}>
                    {item.project?.path ?? t('localCopies.wrongRepository')}
                  </span>
                </span>
              </label>
            )}
          </For>
        </fieldset>
      </div>
      <footer class="gh-dialog-foot">
        {picker.error && (
          <p class="gh-error w-full" role="alert">
            {picker.error}
          </p>
        )}
        <button
          type="button"
          class="gh-btn"
          disabled={picker.busy}
          onClick={close}
        >
          {t('common.cancel')}
        </button>
        <button
          type="button"
          class="gh-btn gh-btn-primary"
          disabled={!picker.selected.length || picker.busy || model.busy}
          onClick={picker.save}
        >
          {picker.busy
            ? t('common.loading')
            : `${t('localCopies.add')} · ${picker.selected.length}`}
        </button>
      </footer>
    </GlassDialog>
  );
}
