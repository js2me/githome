import { useViewModel } from 'mobx-view-model-solid';
import { createEffect, createSignal, Show } from 'solid-js';
import { validNewBranchName } from '@/shared/api/gitlab/endpoints/repository/commits/create-branch';
import { t } from '@/shared/lib/i18n';
import { FilesPageVM } from '../../../model/vm';

export const NewBranchName = (props: {
  value?: string;
  onInput?: (value: string) => void;
}) => {
  const model = useViewModel(FilesPageVM);
  const [value, setValue] = createSignal(props.value ?? '');
  const error = () => {
    if (!value()) return '';
    if (!validNewBranchName(value())) return t('commits.badBranch');
    return model.branchOptions.some(({ name }) => name === value())
      ? t('files.branchExists')
      : '';
  };
  let input!: HTMLInputElement;
  createEffect(() => input.setCustomValidity(error()));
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
        aria-invalid={!!error() || undefined}
        value={value()}
        onInput={(event) => {
          setValue(event.currentTarget.value);
          props.onInput?.(value());
        }}
      />
      <Show when={error()}>
        <span class="gh-error" role="alert">
          {error()}
        </span>
      </Show>
    </>
  );
};
