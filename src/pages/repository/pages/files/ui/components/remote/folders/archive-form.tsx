import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ArrowDownToLine } from '@/shared/lib/solid/icons';
import { archiveFormats } from '../../../../model/remote/folders/archive';
import { FilesPageVM } from '../../../../model/vm';

export const ArchiveForm = () => {
  const model = useViewModel(FilesPageVM);
  const ops = model.operations;
  return (
    <form
      class="repository-remote-form"
      onSubmit={(event) => {
        event.preventDefault();
        void ops.saveArchive(new FormData(event.currentTarget));
      }}
    >
      <fieldset class="gh-dialog-body grid gap-4" disabled={ops.busy}>
        <label class="gh-field">
          {t('folders.format')}
          <select class="gh-input" name="format" data-initial-focus>
            <For each={archiveFormats}>
              {(format) => (
                <option value={format}>{format.toUpperCase()}</option>
              )}
            </For>
          </select>
        </label>
        <Show when={model.project?.lfs_enabled !== false}>
          <label class="flex items-center gap-2">
            <input type="checkbox" name="lfs" checked />
            {t('folders.lfs')}
          </label>
        </Show>
        <details>
          <summary class="cursor-pointer font-semibold text-sm">
            {t('folders.exclude')}
          </summary>
          <label class="gh-field mt-2">
            <span class="gh-hint">{t('folders.excludeHint')}</span>
            <textarea
              class="gh-input min-h-20 resize-y font-mono"
              name="exclude"
              spellcheck={false}
            />
          </label>
        </details>
      </fieldset>
      <footer class="gh-dialog-foot">
        <button
          type="button"
          class="gh-btn gh-btn-quiet"
          onClick={() => (ops.browser ? ops.open('branches') : ops.close())}
        >
          {t('common.cancel')}
        </button>
        <button
          type="submit"
          class="gh-btn gh-btn-primary"
          disabled={ops.busy || !ops.archiveSource}
        >
          <ArrowDownToLine aria-hidden="true" />
          {t('folders.save')}
        </button>
      </footer>
    </form>
  );
};
