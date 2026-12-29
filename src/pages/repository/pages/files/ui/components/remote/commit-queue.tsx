import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { FilesPageVM } from '../../../model/vm';
import { CommitFields } from './commit-fields';

export const QueuePreview = () => {
  const ops = useViewModel(FilesPageVM).operations;
  return (
    <Show when={ops.queue}>
      {(queue) => (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void ops.submit(new FormData(event.currentTarget));
          }}
        >
          <fieldset disabled={ops.busy} class="grid min-w-0 gap-3">
            <p class="text-fg-muted text-xs">{t('files.queueHint')}</p>
            <ul class="max-h-[38dvh] divide-y divide-current/10 overflow-auto">
              <For
                each={queue().actions}
                fallback={<li>{t('files.noChanges')}</li>}
              >
                {(item) => (
                  <li class="flex items-start gap-2 py-2">
                    <div class="min-w-0 flex-1">
                      <p class="text-fg-muted text-xs">
                        {t(
                          item.action === 'update'
                            ? item.encoding
                              ? 'files.replace'
                              : 'files.edit'
                            : item.action === 'create' && item.encoding
                              ? 'files.upload'
                              : `files.${item.action}`,
                        )}
                      </p>
                      <p class="wrap-anywhere font-mono">
                        {item.action === 'move' && `${item.previous_path} → `}
                        {item.file_path}
                      </p>
                      {'content' in item && !item.encoding && (
                        <details>
                          <summary class="cursor-pointer text-fg-link text-xs">
                            {t('files.contents')}
                          </summary>
                          <pre class="max-h-44 overflow-auto p-2 text-xs">
                            {item.content}
                          </pre>
                        </details>
                      )}
                    </div>
                    <button
                      type="button"
                      class="glass-control rounded-md px-3 py-1 text-xs"
                      onClick={() => queue().remove(item)}
                    >
                      {t('files.unstage')}
                    </button>
                  </li>
                )}
              </For>
            </ul>
            <CommitFields />
            <div class="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                class="glass-control rounded-md px-3 py-2"
                onClick={ops.close}
              >
                {t('files.addMore')}
              </button>
              <button
                type="submit"
                disabled={!queue().actions.length}
                class="glass-control rounded-md px-3 py-2 font-semibold text-fg-link disabled:opacity-50"
              >
                {t('common.commit')} ({queue().actions.length})
              </button>
            </div>
          </fieldset>
        </form>
      )}
    </Show>
  );
};
