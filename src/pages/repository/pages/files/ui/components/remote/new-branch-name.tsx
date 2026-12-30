import { useViewModel } from 'mobx-view-model-solid';
import { createEffect, createSignal, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { FilesPageVM } from '../../../model/vm';

export const NewBranchName = (props: {
  value?: string;
  onInput?: (value: string) => void;
}) => {
  const model = useViewModel(FilesPageVM);
  const [value, setValue] = createSignal(props.value ?? '');
  const duplicate = () =>
    model.branchOptions.some(({ name }) => name === value().trim());
  let input!: HTMLInputElement;
  createEffect(() =>
    input.setCustomValidity(duplicate() ? t('files.branchExists') : ''),
  );
  return (
    <>
      <input
        class="gh-input font-mono"
        ref={input}
        name="branch"
        type="text"
        pattern="\S+"
        placeholder="feature/…"
        spellcheck={false}
        autocomplete="off"
        required
        data-initial-focus
        aria-label={t('files.newBranch')}
        aria-invalid={duplicate() || undefined}
        value={value()}
        onInput={(event) => {
          setValue(event.currentTarget.value);
          props.onInput?.(value());
        }}
      />
      <Show when={duplicate()}>
        <span class="gh-error" role="alert">
          {t('files.branchExists')}
        </span>
      </Show>
    </>
  );
};
