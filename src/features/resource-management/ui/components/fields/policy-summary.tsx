import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import type { PolicySummary } from '../../../model/features/access';

export function PolicyPreview(props: { summary: PolicySummary }) {
  return (
    <div class="grid min-w-0 gap-3">
      <dl class="divide-y divide-border-subtle">
        <For each={props.summary.rows}>
          {(row) => (
            <div class="resource-policy-row">
              <dt class="font-medium">{row.label}</dt>
              <dd class="min-w-0 text-fg-muted [overflow-wrap:anywhere]">
                <Show
                  when={
                    row.before.length + row.after.length > 120 ||
                    row.before.includes('\n') ||
                    row.after.includes('\n')
                  }
                  fallback={
                    <>
                      <bdi>{row.before}</bdi> →{' '}
                      <strong class="font-semibold text-fg-default">
                        <bdi>{row.after}</bdi>
                      </strong>
                    </>
                  }
                >
                  <details>
                    <summary class="cursor-pointer text-brand-ink">
                      {t('management.showChange')}
                    </summary>
                    <p class="mt-1 whitespace-pre-wrap">
                      <bdi>{row.before}</bdi>
                    </p>
                    <p class="mt-1 whitespace-pre-wrap font-medium text-fg-default">
                      → <bdi>{row.after}</bdi>
                    </p>
                  </details>
                </Show>
              </dd>
            </div>
          )}
        </For>
      </dl>
      {!!props.summary.hints.length && (
        <aside class="grid gap-2 rounded-lg bg-canvas-muted p-3">
          <For each={props.summary.hints}>
            {(hint, index) => (
              <p
                class={
                  props.summary.published && index() === 0
                    ? 'gh-error'
                    : 'gh-hint'
                }
              >
                {hint}
              </p>
            )}
          </For>
        </aside>
      )}
    </div>
  );
}
