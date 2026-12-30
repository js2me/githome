import { useViewModel } from 'mobx-view-model-solid';
import { createUniqueId, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import type { Group } from '../../../model/cleanup/plan';
import { GitOverviewVM } from '../../../model/vm';

export function CleanupGroup(props: { group: Group }) {
  const state = useViewModel(GitOverviewVM).cleanup!;
  const path = createUniqueId();
  const group = props.group;
  const current = group.row.snapshot!.checkout;
  return (
    <section class="git-cleanup-group" aria-labelledby={path}>
      <h3
        id={path}
        class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1"
      >
        <span class="min-w-0 font-semibold">{group.row.entry.path}</span>
        <code class="gh-hint">
          {current.branch} · {current.head?.slice(0, 10)}
        </code>
      </h3>
      <For each={group.items}>
        {(item) => {
          const branch = item.branch;
          const result = () => state.results.get(item.key);
          return (
            <label class="git-cleanup-row" data-cleanup-item={branch.name}>
              <Show when={state.filtering}>
                <input
                  type="checkbox"
                  checked={state.selected.has(item.key)}
                  onChange={() => state.toggle(item)}
                  aria-label={`${group.row.entry.path} · ${branch.name}`}
                />
              </Show>
              <span class="min-w-0 flex-1">
                <span class="flex flex-wrap items-baseline gap-x-2">
                  <code>{branch.name}</code>
                  <code class="gh-hint">{branch.sha.slice(0, 10)}</code>
                </span>
                <span class="gh-hint block truncate" title={branch.latest}>
                  {branch.latest}
                </span>
                {result() && <span class="gh-error block">{result()}</span>}
              </span>
              <Show when={state.phase === 'report' || result() !== undefined}>
                <span
                  class="gh-hint"
                  classList={{ 'text-brand-ink': result() === '' }}
                >
                  {t(
                    result() === ''
                      ? 'sync.cleanupRemoved'
                      : result()
                        ? 'sync.cleanupFailed'
                        : 'sync.cleanupSkipped',
                  )}
                </span>
              </Show>
            </label>
          );
        }}
      </For>
    </section>
  );
}
