import './comparison.css';
import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { PatchFeedback } from '@/features/download-patch/ui';
import { t } from '@/shared/lib/i18n';
import { ArrowDownToLine } from '@/shared/lib/solid/icons';
import { GitDiff } from '@/shared/ui/git-diff/ui';
import { FilesPageVM } from '../../../../model/vm';
import { Commits } from './commits';
import { ComparisonForm } from './form';

export const Compare = () => {
  const model = useViewModel(FilesPageVM);
  const ops = model.operations;
  const downloads = model.comparisonPatches;
  return (
    <div class="gh-dialog-body">
      <ComparisonForm />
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
