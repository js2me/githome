import './comparison.css';
import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { PatchFeedback } from '@/features/download-patch/ui';
import { t } from '@/shared/lib/i18n';
import { ArrowDownToLine, ArrowUp } from '@/shared/lib/solid/icons';
import { GitDiff } from '@/shared/ui/git-diff/ui';
import { FilesPageVM } from '../../../../model/vm';
import { Commits } from './commits';
import { ComparisonForm } from './form';

export const Compare = () => {
  const model = useViewModel(FilesPageVM);
  const ops = model.operations;
  const downloads = model.comparisonPatches;
  const showResults = (node: HTMLButtonElement) => {
    if (!window.matchMedia('(width < 42rem)').matches) return;
    requestAnimationFrame(() => {
      if (!node.isConnected || !node.getClientRects().length) return;
      node.focus({ preventScroll: true });
      node.parentElement?.scrollIntoView({
        block: 'start',
        behavior: 'instant',
      });
    });
  };
  const edit = (button: HTMLButtonElement) => {
    const form = button
      .closest('.gh-dialog-body')
      ?.querySelector<HTMLFormElement>('.repository-compare-form');
    form
      ?.querySelector<HTMLInputElement>('[name="from"]')
      ?.focus({ preventScroll: true });
    form?.scrollIntoView({ block: 'start', behavior: 'instant' });
  };
  return (
    <div class="gh-dialog-body">
      <ComparisonForm />
      <Show when={ops.comparison} keyed>
        {(result) => (
          <div class="mt-4 grid min-w-0 gap-3">
            <div class="repository-compare-return">
              <button
                type="button"
                ref={showResults}
                class="gh-btn gh-btn-sm gh-btn-quiet"
                data-compare-modify
                onClick={(event) => edit(event.currentTarget)}
              >
                <ArrowUp aria-hidden="true" />
                {t('files.modifyCompare')}
              </button>
              <For each={['from', 'to'] as const}>
                {(side) => (
                  <div class="wrap-anywhere grid min-w-0 gap-0.5">
                    <span class="gh-hint">
                      {result.projects?.[side].fullPath}
                    </span>
                    <code dir="ltr" class="text-xs">
                      {side === 'from' ? '−' : '+'} {result.revisions[side]}
                    </code>
                  </div>
                )}
              </For>
            </div>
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
                <Commits items={result.commits} project={result.projects?.to} />
              </details>
            </Show>
            {result.diffs.length ? (
              <GitDiff
                changes={result.diffs}
                headRef={result.headRef}
                baseRef={result.baseRef}
                loadFileContent={result.loadFileContent}
                loadFileImage={result.loadFileImage}
                loadRequestedPatch={result.loadRequestedPatch}
                openFileHref={result.openFileHref}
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
