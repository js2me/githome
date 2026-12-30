import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { displayGitPath } from '@/shared/lib/repository-files/path/display';
import { CodeCommit, Pencil, Xmark } from '@/shared/lib/solid/icons';
import { isStagedText } from '../../../../model/remote/queue';
import type { FileEdit } from '../../../../model/remote/repository';
import { FilesPageVM } from '../../../../model/vm';
import { CommitFields } from './commit-fields';
import './commit.css';

export const QueuePreview = () => {
  const ops = useViewModel(FilesPageVM).operations;
  const [pending, setPending] = createSignal<FileEdit>();
  let previous: HTMLButtonElement | undefined;
  const keep = () => {
    setPending(undefined);
    queueMicrotask(() => previous?.focus({ preventScroll: true }));
  };
  return (
    <Show when={ops.queue}>
      {(queue) => (
        <form
          class="repository-remote-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!pending() && ops.writableProject)
              void ops.submit(new FormData(event.currentTarget));
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && pending()) {
              event.preventDefault();
              keep();
            }
          }}
        >
          <fieldset
            class="gh-dialog-body grid gap-4"
            disabled={ops.busy}
            inert={!!pending()}
          >
            <ul class="repository-commit-queue">
              <For
                each={queue().actions}
                fallback={<li class="gh-hint">{t('files.noChanges')}</li>}
              >
                {(item) => (
                  <li>
                    <span
                      class="repository-branch-tag"
                      data-action={item.action}
                    >
                      {t(
                        item.action === 'update'
                          ? item.encoding
                            ? 'files.replace'
                            : 'files.edit'
                          : item.action === 'create' && item.encoding
                            ? 'files.upload'
                            : `files.${item.action}`,
                      )}
                    </span>
                    <div class="min-w-0 flex-1">
                      <code class="wrap-anywhere whitespace-pre-wrap">
                        {item.action === 'move' &&
                          `${displayGitPath(item.previous_path)} → `}
                        {displayGitPath(item.file_path)}
                      </code>
                      {isStagedText(item) && (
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
                    {isStagedText(item) && (
                      <button
                        type="button"
                        name="editStaged"
                        class="gh-btn gh-btn-icon gh-btn-sm gh-btn-quiet"
                        title={t('files.editStaged')}
                        aria-label={`${t('files.editStaged')} · ${displayGitPath(item.file_path)}`}
                        onClick={() => ops.editStaged(item)}
                      >
                        <Pencil aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      name="unstage"
                      class="gh-btn gh-btn-icon gh-btn-sm gh-btn-quiet"
                      title={t('files.unstage')}
                      aria-label={`${t('files.unstage')} · ${displayGitPath(item.file_path)}`}
                      onClick={(event) => {
                        if (isStagedText(item) && item.content) {
                          previous = event.currentTarget;
                          setPending(item);
                        } else queue().remove(item);
                      }}
                    >
                      <Xmark aria-hidden="true" />
                    </button>
                  </li>
                )}
              </For>
            </ul>
            <p class="gh-hint">
              {t(ops.writableProject ? 'files.queueHint' : 'files.readOnly')}
            </p>
            <CommitFields />
          </fieldset>
          <footer class="gh-dialog-foot">
            <Show
              when={pending()}
              fallback={
                <>
                  <button
                    type="button"
                    class="gh-btn"
                    disabled={ops.busy}
                    onClick={ops.close}
                  >
                    {t('files.addMore')}
                  </button>
                  <button
                    type="submit"
                    class="gh-btn gh-btn-primary"
                    disabled={
                      !queue().actions.length ||
                      ops.busy ||
                      !ops.writableProject
                    }
                  >
                    <CodeCommit aria-hidden="true" />
                    {t('files.commitNow')} ({queue().actions.length})
                  </button>
                </>
              }
            >
              {(item) => (
                <>
                  <p
                    class="wrap-anywhere max-h-[20dvh] basis-full overflow-auto whitespace-pre-wrap"
                    role="alert"
                  >
                    {t('files.discardText', {
                      file: displayGitPath(item().file_path),
                    })}
                  </p>
                  <button
                    type="button"
                    class="gh-btn"
                    ref={(node) => queueMicrotask(() => node.focus())}
                    onClick={keep}
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="button"
                    class="gh-btn gh-btn-danger"
                    onClick={() => {
                      queue().remove(item());
                      setPending(undefined);
                    }}
                  >
                    {t('files.discard')}
                  </button>
                </>
              )}
            </Show>
          </footer>
        </form>
      )}
    </Show>
  );
};
