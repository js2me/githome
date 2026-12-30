import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, onCleanup, Show } from 'solid-js';
import { gzipArchive } from '@/shared/api/gitlab/endpoints/administration/verification';
import { t } from '@/shared/lib/i18n';
import { ResourceVM } from '../../../model/vm';
import { DestinationPicker } from './destination';
import { NamePath } from './name-path';

export function ImportFields() {
  const model = useViewModel(ResourceVM);
  const [name, setName] = createSignal('');
  const [invalid, setInvalid] = createSignal(false);
  let input!: HTMLInputElement;
  const select = async () => {
    const file = input.files?.[0];
    input.setCustomValidity('');
    setName(file?.name ?? '');
    setInvalid(false);
    if (!file) return;
    const valid = await gzipArchive(file).catch(() => false);
    if (input.files?.[0] !== file || valid) return;
    input.setCustomValidity(t('management.invalidFile'));
    setInvalid(true);
  };
  onCleanup(() => {
    input.value = '';
  });
  return (
    <>
      <div class="grid min-w-0 gap-1.5">
        <label class="gh-field">
          {t('management.archiveFile')}
          <input
            ref={input}
            class="gh-input min-w-0"
            name="file"
            type="file"
            accept=".tar.gz,.tgz,application/gzip"
            onChange={select}
            aria-invalid={invalid()}
            required
          />
        </label>
        <Show when={name()}>
          <div class="flex min-w-0 flex-wrap items-center gap-2">
            <span class="gh-hint break-all">{name()}</span>
            <button
              type="button"
              class="gh-btn gh-btn-sm"
              onClick={() => {
                input.value = '';
                void select();
                input.focus();
              }}
            >
              {t('sync.clear')}
            </button>
          </div>
        </Show>
        <Show
          when={invalid()}
          fallback={<span class="gh-hint">{t('management.importHint')}</span>}
        >
          <span role="alert" class="gh-error">
            {t('management.invalidFile')}
          </span>
        </Show>
      </div>
      <NamePath />
      <DestinationPicker group={model.action === 'importGroup'} />
    </>
  );
}
