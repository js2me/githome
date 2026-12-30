import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { Impact } from '@/pages/repository/pages/settings/ui/components/protection/impact';
import { t } from '@/shared/lib/i18n';
import { FilesPageVM } from '../../../../model/vm';
import { BranchGrants } from './grants';

export function BranchReview() {
  const ops = useViewModel(FilesPageVM).operations;
  return (
    <>
      <Show when={ops.protection}>
        {(result) => (
          <div>
            <Show when={result().blocked}>
              {(reason) => (
                <p role="alert" class="gh-error">
                  {t(reason())}
                </p>
              )}
            </Show>
            <Show when={result().change}>
              {(change) => (
                <>
                  <p class="wrap-anywhere">
                    {change().draft
                      ? t('files.protectNotice')
                      : t('protection.confirm', { name: result().review.name })}
                  </p>
                  <Show when={change().original}>
                    {(rule) => <BranchGrants rule={rule()} />}
                  </Show>
                </>
              )}
            </Show>
            <Impact review={result().review} />
          </div>
        )}
      </Show>
      <Show when={ops.merged}>
        {(review) => (
          <div class="grid min-w-0 gap-2">
            <p class="wrap-anywhere">
              {t('files.mergedNotice', {
                count: review().branches.length,
                branch: review().base,
              })}
            </p>
            <ul
              data-merged-review
              class="grid max-h-52 min-w-0 divide-y divide-[var(--color-border-subtle)] overflow-y-auto overscroll-contain font-mono text-xs"
            >
              <For each={review().branches}>
                {(branch) => (
                  <li class="flex min-w-0 justify-between gap-2 py-2">
                    <bdi class="wrap-anywhere min-w-0">{branch.name}</bdi>
                    <code class="text-fg-muted" title={branch.commit?.id}>
                      {branch.commit?.id.slice(0, 8)}
                    </code>
                  </li>
                )}
              </For>
            </ul>
            <Show when={ops.writing}>
              <p role="status" class="gh-hint">
                {t('files.cleanupProgress', {
                  deleted: ops.removed,
                  total: review().branches.length,
                })}
              </p>
            </Show>
          </div>
        )}
      </Show>
    </>
  );
}
