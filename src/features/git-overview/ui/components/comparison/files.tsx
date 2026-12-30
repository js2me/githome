import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { GitDiff } from '@/shared/ui/git-diff/ui';
import { GitOverviewVM } from '../../../model/vm';
import { ComparisonStatus } from './status';

export function ComparisonFiles() {
  const state = useViewModel(GitOverviewVM).comparison;
  const batch = 100;
  const selection = state.file ? state.files.indexOf(state.file) : -1;
  const [limit, setLimit] = createSignal(Math.max(batch, selection + 1));
  let preview!: HTMLDivElement;
  let list!: HTMLDivElement;
  const choose = (file: NonNullable<typeof state.file>) => {
    if (state.file !== file) void state.select(file);
    preview.scrollTop = 0;
  };
  const search = (value: string) => {
    state.search = value;
    list.scrollTop = 0;
    setLimit(batch);
  };
  return (
    <Show
      when={state.result?.files.length}
      fallback={
        <p class="gh-hint p-8 text-center" data-compare-empty>
          {t('sync.compareIdentical')}
        </p>
      }
    >
      <div class="local-compare-layout">
        <div class="local-compare-sidebar">
          <div class="p-2">
            <input
              type="search"
              class="gh-input"
              data-compare-search
              aria-label={t('forge.filePathSearch')}
              placeholder={t('forge.filePathSearch')}
              value={state.search}
              onInput={(e) => search(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.isComposing) return;
                if (e.key === 'Escape' && state.search) {
                  e.preventDefault();
                  search('');
                } else if (e.key === 'Enter' && state.files[0]) {
                  e.preventDefault();
                  choose(state.files[0]);
                  list.querySelector('button')?.focus();
                }
              }}
            />
          </div>
          <div
            class="local-compare-list"
            ref={(element) => {
              list = element;
              if (selection > 0)
                queueMicrotask(() =>
                  element
                    .querySelector('[aria-pressed="true"]')
                    ?.scrollIntoView({ block: 'nearest' }),
                );
            }}
          >
            <For
              each={state.files.slice(0, limit())}
              fallback={
                <p class="gh-hint px-3 py-2">{t('files.noFilesFound')}</p>
              }
            >
              {(file) => (
                <button
                  type="button"
                  class="local-compare-file"
                  aria-pressed={state.file === file}
                  data-compare-path={file.path}
                  title={
                    file.oldPath ? `${file.oldPath} → ${file.path}` : file.path
                  }
                  onClick={() => choose(file)}
                  onKeyDown={(e) => {
                    if (e.isComposing || e.altKey || e.metaKey || e.ctrlKey)
                      return;
                    const next =
                      e.key === 'ArrowDown'
                        ? e.currentTarget.nextElementSibling
                        : e.key === 'ArrowUp'
                          ? e.currentTarget.previousElementSibling
                          : null;
                    if (next instanceof HTMLButtonElement) {
                      e.preventDefault();
                      next.focus();
                    }
                  }}
                >
                  <span
                    class="local-compare-letter"
                    data-status={file.status}
                    aria-label={t(`review.${file.status}`)}
                    title={t(`review.${file.status}`)}
                  >
                    {
                      { added: 'A', modified: 'M', renamed: 'R', deleted: 'D' }[
                        file.status
                      ]
                    }
                  </span>
                  <span class="min-w-0 [overflow-wrap:anywhere]">
                    {file.oldPath && (
                      <span class="block text-fg-muted">{file.oldPath} → </span>
                    )}
                    <bdi dir="ltr">{file.path}</bdi>
                  </span>
                </button>
              )}
            </For>
            {state.files.length > limit() && (
              <button
                type="button"
                class="gh-btn gh-btn-sm m-2"
                onClick={() => setLimit(limit() + batch)}
              >
                {t('sync.compareMore')}
              </button>
            )}
          </div>
        </div>
        <div class="local-compare-preview" ref={preview}>
          <Show when={state.patch} keyed fallback={<ComparisonStatus file />}>
            {(patch) => (
              <>
                {patch.a_mode !== patch.b_mode &&
                  !patch.new_file &&
                  !patch.deleted_file && (
                    <p class="gh-hint mb-2">
                      {t('sync.compareMode')} ·{' '}
                      <code>
                        {patch.a_mode} → {patch.b_mode}
                      </code>
                    </p>
                  )}
                <GitDiff
                  changes={[patch]}
                  discussions={[]}
                  canComment={false}
                  isSubmittingComment={false}
                  submitCommentError={null}
                  onAddComment={async () => false}
                  onClearSubmitError={() => undefined}
                />
              </>
            )}
          </Show>
        </div>
      </div>
    </Show>
  );
}
