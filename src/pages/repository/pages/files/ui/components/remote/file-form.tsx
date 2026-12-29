import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, For, Show } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { decodeContent, type EditMode } from '../../../model/remote/edit';
import { FilesPageVM } from '../../../model/vm';
import { CommitFields } from './commit-fields';

const input = 'glass-input w-full min-w-0 rounded-lg px-3 py-2 font-mono';
export const FileForm = (props: { mode: EditMode }) => {
  const model = useViewModel(FilesPageVM);
  const ops = model.operations;
  const mode = props.mode;
  const creating =
    mode === 'create' || mode === 'upload' || mode === 'directory';
  const selected = model.selectedFilePath ?? '';
  const directory = selected.slice(0, selected.lastIndexOf('/') + 1);
  const [path, setPath] = createSignal(creating ? directory : selected);
  const [uploads, setUploads] = createSignal<string[]>([]);
  const multiple = () => uploads().length > 1;
  const queued = () => Boolean(ops.queue?.actions.length);
  return (
    <Show when={creating || !!ops.snapshot}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          if (multiple() || queued()) void ops.stage(data);
          else void ops.submit(data);
        }}
      >
        <fieldset disabled={ops.busy} class="grid min-w-0 gap-3">
          {(mode === 'upload' || mode === 'replace') && (
            <input
              required
              class={input}
              type="file"
              multiple={mode === 'upload'}
              name="upload"
              aria-label={t(`files.${mode}`)}
              onChange={(e) => {
                const list = Array.from(
                  e.currentTarget.files ?? [],
                  (file) => file.name,
                );
                setUploads(list);
                if (creating)
                  setPath(list.length === 1 ? directory + list[0] : directory);
              }}
            />
          )}
          {(creating || mode === 'move') && (
            <label class="grid gap-1">
              {t(multiple() ? 'files.uploadFolder' : 'files.path')}
              <input
                required={!multiple()}
                name="path"
                value={path()}
                class={input}
                onInput={(e) => setPath(e.currentTarget.value)}
              />
            </label>
          )}
          {multiple() && (
            <ul class="max-h-36 overflow-auto font-mono text-xs">
              <For each={uploads()}>
                {(name) => <li class="wrap-anywhere">{name}</li>}
              </For>
            </ul>
          )}
          {(mode === 'edit' || mode === 'create') && (
            <label class="grid gap-1">
              {t('files.contents')}
              <textarea
                name="content"
                class={cn(input, 'h-[36dvh] text-xs leading-relaxed')}
                value={
                  ops.snapshot
                    ? (decodeContent(ops.snapshot.content) ?? '')
                    : ''
                }
                spellcheck={false}
                wrap="off"
              />
            </label>
          )}
          {mode === 'chmod' && (
            <strong>
              {t(
                ops.snapshot?.execute_filemode
                  ? 'files.notExecutable'
                  : 'files.executable',
              )}
            </strong>
          )}
          {!queued() && !multiple() && <CommitFields />}
          <div class="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={(event) => {
                const form = event.currentTarget.form;
                if (form) void ops.stage(new FormData(form));
              }}
              name="stage"
              class="glass-control rounded-md px-3 py-2 text-fg-link disabled:opacity-50"
              disabled={mode === 'move' && path() === selected}
            >
              {t('files.stage')}
            </button>
            {!queued() && !multiple() && (
              <button
                type="submit"
                class="glass-control justify-self-end rounded-md px-4 py-2 font-semibold disabled:opacity-50"
                disabled={mode === 'move' && path() === selected}
              >
                {mode === 'delete' ? (
                  <span class="text-rose-600 dark:text-rose-400">
                    {t('files.delete')}
                  </span>
                ) : (
                  t('common.commit')
                )}
              </button>
            )}
          </div>
        </fieldset>
      </form>
    </Show>
  );
};
