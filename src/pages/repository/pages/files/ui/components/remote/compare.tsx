import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, createUniqueId, For, Show } from 'solid-js';
import { PatchFeedback } from '@/features/download-patch/ui';
import { t } from '@/shared/lib/i18n';
import { ArrowDownToLine, ArrowRightArrowLeft } from '@/shared/lib/solid/icons';
import { GitDiff } from '@/shared/ui/git-diff/ui';
import { FilesPageVM } from '../../../model/vm';
import { Commits } from './commits';

export const Compare = () => {
  const model = useViewModel(FilesPageVM);
  const ops = model.operations;
  const downloads = model.comparisonPatches;
  const target = ops.target?.name ?? model.ref;
  const source = model.ref === target ? model.defaultBranch : model.ref;
  const suggestions = createUniqueId();
  const [from, setFrom] = createSignal(source ?? '');
  const [to, setTo] = createSignal(target === source ? '' : (target ?? ''));
  const ready = () =>
    !!from().trim() && !!to().trim() && to().trim() !== from().trim();
  const swap = () => {
    ops.clearComparison();
    const previous = from();
    setFrom(to());
    setTo(previous);
  };
  return (
    <div class="gh-dialog-body">
      <form
        onInput={ops.clearComparison}
        onSubmit={(event) => {
          event.preventDefault();
          if (ready())
            void ops.compare(
              from(),
              to(),
              new FormData(event.currentTarget).has('straight'),
            );
        }}
      >
        <fieldset class="grid min-w-0 gap-3" disabled={ops.busy}>
          <div class="repository-comparison">
            <label class="gh-field">
              {t('files.from')}
              <input
                name="from"
                required
                class="gh-input font-mono"
                value={from()}
                list={suggestions}
                spellcheck={false}
                autocomplete="off"
                onInput={(event) => setFrom(event.currentTarget.value)}
              />
            </label>
            <button
              type="button"
              class="gh-btn gh-btn-icon gh-btn-quiet"
              title={t('files.swap')}
              aria-label={t('files.swap')}
              onClick={swap}
            >
              <ArrowRightArrowLeft aria-hidden="true" />
            </button>
            <label class="gh-field">
              {t('files.to')}
              <input
                name="to"
                required
                class="gh-input font-mono"
                data-initial-focus
                value={to()}
                list={suggestions}
                spellcheck={false}
                autocomplete="off"
                onInput={(event) => setTo(event.currentTarget.value)}
              />
            </label>
            <datalist id={suggestions}>
              <For each={model.branchOptions}>
                {(item) => <option value={item.name} />}
              </For>
            </datalist>
          </div>
          <div class="flex flex-wrap items-center gap-3">
            <label class="gh-hint me-auto flex items-center gap-2">
              <input type="checkbox" name="straight" class="accent-brand" />
              {t('files.straight')}
            </label>
            <button
              class="gh-btn gh-btn-primary"
              type="submit"
              disabled={!ready()}
            >
              {t('files.compare')}
            </button>
          </div>
          <Show when={!ready()}>
            <p class="gh-hint">{t('files.chooseRefs')}</p>
          </Show>
        </fieldset>
      </form>
      <Show when={ops.comparison} keyed>
        {(result) => (
          <div class="mt-4 grid min-w-0 gap-3">
            <Show when={downloads.available}>
              <div class="flex min-w-0 flex-wrap items-center gap-2">
                <span class="gh-hint me-auto inline-flex items-center gap-1">
                  <ArrowDownToLine className="size-4" aria-hidden="true" />
                  {t('patchExport.download')}
                </span>
                <For each={['diff', 'patch'] as const}>
                  {(format) => (
                    <button
                      class="gh-btn gh-btn-sm"
                      type="button"
                      data-patch-format={format}
                      title={t(
                        format === 'diff'
                          ? 'patchExport.diff'
                          : 'patchExport.patch',
                      )}
                      aria-label={t(
                        format === 'diff'
                          ? 'patchExport.diff'
                          : 'patchExport.patch',
                      )}
                      disabled={downloads.busy}
                      onClick={() => void downloads.save(format)}
                    >
                      .{format}
                    </button>
                  )}
                </For>
              </div>
              <PatchFeedback
                busy={downloads.busy}
                fallback={downloads.fallback}
              />
            </Show>
            {(result.compare_timeout ||
              result.diffs.some(
                (file) => file.collapsed || file.too_large,
              )) && (
              <p role="alert" class="gh-error">
                {t('files.partialDiff')}
              </p>
            )}
            <Show when={result.commits.length}>
              <details
                class="repository-compare-commits"
                open={result.commits.length <= 3}
              >
                <summary class="cursor-pointer py-2 font-medium text-sm">
                  {t('analytics.commits')}{' '}
                  <span class="repository-count">{result.commits.length}</span>
                </summary>
                <Commits items={result.commits} />
              </details>
            </Show>
            {result.diffs.length ? (
              <GitDiff
                changes={result.diffs}
                headRef={result.headRef}
                baseRef={result.baseRef}
                loadFileContent={result.loadFileContent}
                loadFileImage={result.loadFileImage}
                discussions={[]}
                canComment={false}
                isSubmittingComment={false}
                submitCommentError={null}
                onAddComment={async () => false}
                onClearSubmitError={() => undefined}
              />
            ) : (
              !result.compare_timeout && (
                <p class="gh-hint">{t('files.noChanges')}</p>
              )
            )}
          </div>
        )}
      </Show>
    </div>
  );
};
