import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { Impact } from '@/pages/repository/pages/settings/ui/components/protection/impact';
import {
  accessFields,
  accessLabels,
} from '@/shared/lib/gitlab/protection/rules';
import { t } from '@/shared/lib/i18n';
import { describeGrant } from '../../../../model/remote/safety/protection';
import { FilesPageVM } from '../../../../model/vm';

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
                    {(rule) => (
                      <dl class="mt-3 grid min-w-0 gap-2 text-[13px]">
                        <For each={accessFields}>
                          {(field) => (
                            <Show when={rule()[field]}>
                              {(levels) => (
                                <div class="flex flex-wrap items-baseline justify-between gap-x-3">
                                  <dt class="text-fg-muted">
                                    {t(accessLabels[field])}
                                  </dt>
                                  <dd class="wrap-anywhere min-w-0 font-medium">
                                    <bdi>
                                      {levels().length
                                        ? levels().map(describeGrant).join(', ')
                                        : t(
                                            field === 'unprotect_access_levels'
                                              ? 'protection.implicit'
                                              : 'protection.unset',
                                          )}
                                    </bdi>
                                  </dd>
                                </div>
                              )}
                            </Show>
                          )}
                        </For>
                        {rule().code_owner_approval_required && (
                          <dt>{t('protection.ownersOn')}</dt>
                        )}
                        {rule().allow_force_push && (
                          <dt>{t('protection.forceOn')}</dt>
                        )}
                      </dl>
                    )}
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
