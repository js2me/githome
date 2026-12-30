import { createSignal, For, Show } from 'solid-js';
import { getLocale, t } from '@/shared/lib/i18n';
import { ArrowUpToLine, File } from '@/shared/lib/solid/icons';

export const Upload = (props: {
  multiple: boolean;
  onSelect: (files: File[]) => void;
}) => {
  const [files, setFiles] = createSignal<File[]>([]);
  const [dragging, setDragging] = createSignal(false);
  const [error, setError] = createSignal(false);
  const select = (input: HTMLInputElement) => {
    const next = Array.from(input.files ?? []);
    setError(false);
    setFiles(next);
    props.onSelect(next);
  };
  let input!: HTMLInputElement;
  return (
    <div class="grid min-w-0 gap-2">
      <label
        class="repository-upload"
        data-active={dragging()}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          const next = event.dataTransfer?.files;
          if (!next?.length) return;
          if (!props.multiple && next.length !== 1) {
            input.value = '';
            select(input);
            setError(true);
            return;
          }
          input.files = next;
          select(input);
        }}
      >
        <ArrowUpToLine aria-hidden="true" />
        <span>{t(props.multiple ? 'files.dropFiles' : 'files.dropFile')}</span>
        <input
          class="sr-only"
          ref={input}
          type="file"
          multiple={props.multiple}
          name="upload"
          required
          data-initial-focus
          onChange={(event) => select(event.currentTarget)}
        />
      </label>
      <Show when={error()}>
        <p class="gh-error" role="alert">
          {t('files.singleUpload')}
        </p>
      </Show>
      <Show when={files().length}>
        <ul class="max-h-36 overflow-auto">
          <For each={files()}>
            {(file) => (
              <li class="flex items-center gap-2 py-1 text-xs">
                <File className="shrink-0 text-fg-muted" aria-hidden="true" />
                <span
                  class="min-w-0 flex-1 truncate font-mono"
                  title={file.name}
                >
                  {file.name}
                </span>
                <span class="gh-hint">
                  {file.size.toLocaleString(getLocale(), {
                    style: 'unit',
                    unit: 'byte',
                    unitDisplay: 'long',
                  })}
                </span>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </div>
  );
};
