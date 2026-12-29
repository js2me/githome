import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { GitOverviewVM } from '../../model/vm';

const button =
  'glass-control rounded-md px-3 py-1.5 text-xs disabled:opacity-50';

export function CopyPicker() {
  const model = useViewModel(GitOverviewVM);
  const picker = model.picker;
  return (
    <>
      {picker.busy && <p role="status">{t('common.loading')}</p>}
      {picker.error && <p role="alert">{picker.error}</p>}
      {picker.matches.length > 0 && (
        <fieldset
          disabled={picker.busy || model.busy}
          class="mb-3 grid gap-2 rounded-md border border-[var(--glass-border)] p-3 text-xs"
        >
          <legend>{t('sync.pick')}</legend>
          <div class="max-h-60 overflow-y-auto">
            <For each={picker.matches}>
              {(item) => (
                <label class="flex items-center gap-2 break-all py-1">
                  <input
                    type="checkbox"
                    disabled={!item.project}
                    checked={picker.checked.has(item.id)}
                    onChange={() => picker.toggle(item.id)}
                  />
                  <span>
                    {item.path} →{' '}
                    {item.project?.path ?? t('localCopies.wrongRepository')}
                  </span>
                </label>
              )}
            </For>
          </div>
          <div class="flex justify-end gap-2">
            <button type="button" class={button} onClick={picker.reset}>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              class={button}
              disabled={!picker.selected.length}
              onClick={picker.save}
            >
              {t('localCopies.add')} · {picker.selected.length}
            </button>
          </div>
        </fieldset>
      )}
    </>
  );
}
