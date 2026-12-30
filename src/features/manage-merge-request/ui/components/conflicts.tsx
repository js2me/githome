import { useViewModel } from 'mobx-view-model-solid';
import {
  createEffect,
  createResource,
  createUniqueId,
  For,
  Show,
} from 'solid-js';
import { t } from '@/shared/lib/i18n';
import {
  ArrowRotateLeft,
  ArrowUpRightFromSquare,
  ChevronLeft,
  ChevronRight,
} from '@/shared/lib/solid/icons';
import type { Resolution } from '../../model/conflicts/draft';
import { ManageMergeRequestVM } from '../../model/vm';

export function Conflicts(props: { onReady: (ready: boolean) => void }) {
  const model = useViewModel(ManageMergeRequestVM);
  const [draft, { refetch }] = createResource(() => model.loadConflicts());
  const editorId = createUniqueId();
  createEffect(() =>
    props.onReady(!draft.loading && !draft.error && draft()?.pending === 0),
  );
  return (
    <>
      <p>
        {t('mrManage.conflictHint', {
          source: model.request?.source_branch,
          target: model.request?.target_branch,
        })}{' '}
        <a
          class="inline-flex items-center gap-1 text-[var(--glass-accent)]"
          href={`${model.request?.web_url}/conflicts`}
          target="_blank"
          rel="noreferrer"
        >
          {t('users.openInGitLab')}
          <ArrowUpRightFromSquare aria-hidden="true" className="size-3" />
        </a>
      </p>
      <Show
        when={!draft.error}
        fallback={
          <p role="alert" class="gh-error">
            {t('mrManage.conflictsUnavailable')}{' '}
            <button
              type="button"
              class="gh-btn gh-btn-sm"
              onClick={() => void refetch()}
            >
              {t('common.retry')}
            </button>
          </p>
        }
      >
        <Show when={draft()} keyed fallback={t('common.loading')}>
          {(state) => {
            let editor!: HTMLTextAreaElement;
            const showBlock = () => {
              const block = state.block;
              editor.focus({ preventScroll: true });
              if (!block) return;
              editor.setSelectionRange(block.start, block.end);
              const lineHeight = Number.parseFloat(
                getComputedStyle(editor).lineHeight,
              );
              editor.scrollTop = Math.max(0, (block.line - 2) * lineHeight);
            };
            const step = (index: number) => {
              state.select(index);
              editor.scrollTop = 0;
              editor.scrollLeft = 0;
            };
            const resolve = (choice: Resolution) => {
              state.resolve(choice);
              showBlock();
            };
            const path = (index: number) => {
              const file = state.original[index];
              return file.ourPath === file.theirPath
                ? file.ourPath
                : `${file.ourPath} ← ${file.theirPath}`;
            };
            return (
              <>
                <div class="gh-field">
                  <div class="flex flex-wrap items-center justify-between gap-1">
                    <label for={editorId} class="min-w-0 break-all">
                      {path(state.index)}
                    </label>
                    <span class="gh-hint" role="status">
                      {t('mrManage.resolvedFiles', {
                        done: state.files.length - state.pending,
                        total: state.files.length,
                      })}
                    </span>
                  </div>
                  <Show when={state.files.length > 1}>
                    <div class="flex items-center gap-2">
                      <select
                        class="gh-input"
                        aria-label={t('mrManage.conflictFile')}
                        value={state.index}
                        onChange={(event) =>
                          step(Number(event.currentTarget.value))
                        }
                      >
                        <For each={state.original}>
                          {(_, index) => (
                            <option value={index()}>
                              {state.files[index()].pending ? '• ' : '✓ '}
                              {path(index())}
                            </option>
                          )}
                        </For>
                      </select>
                      <button
                        class="gh-btn gh-btn-icon"
                        type="button"
                        aria-label={t('mrManage.previousFile')}
                        disabled={state.index === 0}
                        onClick={() => step(state.index - 1)}
                      >
                        <ChevronLeft />
                      </button>
                      <button
                        class="gh-btn gh-btn-icon"
                        type="button"
                        aria-label={t('mrManage.nextFile')}
                        disabled={state.index === state.files.length - 1}
                        onClick={() => step(state.index + 1)}
                      >
                        <ChevronRight />
                      </button>
                    </div>
                  </Show>
                  <div class="flex flex-wrap items-center gap-1">
                    <Show
                      when={state.block}
                      fallback={
                        state.active.pending ? (
                          <span class="gh-error">{t('mrManage.markers')}</span>
                        ) : null
                      }
                    >
                      {(block) => (
                        <>
                          <button
                            type="button"
                            class="gh-btn gh-btn-sm gh-btn-quiet"
                            onClick={showBlock}
                          >
                            {t('mrManage.conflictLine', { line: block().line })}
                          </button>
                          <button
                            type="button"
                            class="gh-btn gh-btn-sm"
                            onClick={() => resolve('upper')}
                          >
                            {t('mrManage.upper')}
                          </button>
                          <button
                            type="button"
                            class="gh-btn gh-btn-sm"
                            onClick={() => resolve('lower')}
                          >
                            {t('mrManage.lower')}
                          </button>
                          <button
                            type="button"
                            class="gh-btn gh-btn-sm"
                            onClick={() => resolve('both')}
                          >
                            {t('mrManage.both')}
                          </button>
                        </>
                      )}
                    </Show>
                    <Show when={state.active.previous !== undefined}>
                      <button
                        class="gh-btn gh-btn-sm gh-btn-quiet"
                        type="button"
                        onClick={() => {
                          state.undo();
                          showBlock();
                        }}
                      >
                        <ArrowRotateLeft />
                        {t('mrManage.undo')}
                      </button>
                    </Show>
                  </div>
                  <textarea
                    ref={editor}
                    id={editorId}
                    class="gh-input"
                    wrap="off"
                    spellcheck={false}
                    rows={12}
                    name="resolved"
                    value={state.active.text}
                    onInput={(event) => state.edit(event.currentTarget.value)}
                  />
                </div>
                <label class="gh-field">
                  {t('files.message')}
                  <input class="gh-input" name="message" />
                </label>
              </>
            );
          }}
        </Show>
      </Show>
    </>
  );
}
