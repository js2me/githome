import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { checkoutLabel } from '@/features/local-copies/model/context';
import { t } from '@/shared/lib/i18n';
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  CodeFork,
  FolderOpen,
} from '@/shared/lib/solid/icons';
import {
  columns,
  commitParts,
  copyName,
  stateLabels,
  stateOf,
  timeLabel,
} from '../../model/list';
import type { CopyRow } from '../../model/overview';
import { GitOverviewVM } from '../../model/vm';

export function CheckoutRow(props: { row: CopyRow }) {
  const model = useViewModel(GitOverviewVM);
  const row = props.row;
  const { entry, snapshot } = row;
  const { name, parent } = copyName(entry.path);
  const branch =
    snapshot && checkoutLabel(snapshot.checkout.branch, snapshot.checkout.head);
  const state = stateOf(row);
  const latest = snapshot?.latest ? commitParts(snapshot.latest) : undefined;
  const current = () => model.inspectedId === entry.id;
  return (
    <tr
      data-git-row={entry.id}
      data-selected={model.selected.has(entry.id)}
      data-active={current()}
    >
      <td class="git-check">
        <input
          type="checkbox"
          aria-label={entry.path}
          checked={model.selected.has(entry.id)}
          onChange={() => model.toggle(entry.id)}
        />
      </td>
      <td class="git-col-name">
        <button
          type="button"
          data-git-detail
          aria-expanded={current()}
          aria-controls="git-inspector"
          title={entry.path}
          aria-label={t('sync.details', { path: entry.path })}
          onClick={() => model.inspect(current() ? null : entry.id)}
        >
          <strong class="truncate">{name}</strong>
          <span class="git-directory truncate">
            <bdi dir="ltr">{parent}</bdi>
          </span>
        </button>
      </td>
      <td class="git-col-branch">
        <button
          type="button"
          class="git-branch-link"
          title={branch}
          aria-label={`${t('sync.branches')} · ${branch ?? name}`}
          disabled={!snapshot?.checkout.head}
          onClick={() => model.inspect(entry.id, 'branches')}
        >
          {branch && (
            <CodeFork aria-hidden="true" className="size-3.5 shrink-0" />
          )}
          <code class="truncate">{branch || '—'}</code>
        </button>
      </td>
      <For each={['behind', 'ahead'] as const}>
        {(column) => {
          const count = snapshot?.upstream?.[column];
          return (
            <td
              class={`git-col-${column}`}
              data-nonzero={!!count}
              title={
                row.fetched
                  ? t('sync.checkedAt', { time: timeLabel(row.fetched) })
                  : t('sync.cached')
              }
            >
              <span>
                {column === 'behind' ? (
                  <ArrowDown aria-hidden="true" />
                ) : (
                  <ArrowUp aria-hidden="true" />
                )}
                <span class="sr-only">{t(columns[column])} </span>
                {count ?? '—'}
              </span>
            </td>
          );
        }}
      </For>
      <td class="git-col-status">
        <span
          class="git-state"
          data-state={state}
          title={
            row.error ||
            (snapshot?.dirty ? t('sync.dirty') : t(stateLabels[state]))
          }
        >
          <span class="truncate">{t(stateLabels[state])}</span>
        </span>
      </td>
      <td class="git-col-latest">
        <Show when={latest} fallback={<span class="gh-hint">—</span>}>
          {(commit) => (
            <div title={snapshot?.latest}>
              <p class="truncate">{commit().subject}</p>
              <div class="git-subline">
                <code>{commit().sha}</code>
                <time>{commit().date}</time>
              </div>
            </div>
          )}
        </Show>
      </td>
      <td class="git-shortcuts">
        <div>
          <button
            type="button"
            class="gh-btn gh-btn-icon gh-btn-sm gh-btn-quiet"
            title={t('localCopies.openFiles')}
            aria-label={`${t('localCopies.openFiles')} · ${name}`}
            disabled={!snapshot}
            onClick={() => model.openFiles(row)}
          >
            <FolderOpen aria-hidden="true" />
          </button>
          <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
        </div>
      </td>
    </tr>
  );
}
