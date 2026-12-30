import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { SharingDialogVM } from '../../model/vm';

export function Lookup() {
  const model = useViewModel(SharingDialogVM);
  const project = model.operation.type === 'import';
  return (
    <fieldset
      class="grid min-w-0 gap-2"
      disabled={model.pending || model.blocked || !!model.result}
    >
      {model.selected ? (
        <div class="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg bg-canvas-muted p-2.5">
          <div class="min-w-0">
            <div class="font-semibold">{model.selected.name}</div>
            <div class="text-fg-muted text-xs">
              {model.selected.path} · #{model.selected.id}
            </div>
          </div>
          {model.operation.type !== 'revoke' && !model.result && (
            <button
              type="button"
              class="gh-btn gh-btn-sm"
              onClick={() => model.lookup(model.search)}
            >
              {t('teamLinks.change')}
            </button>
          )}
        </div>
      ) : (
        <>
          <label class="gh-field">
            {t(project ? 'teamLinks.findProject' : 'teamLinks.findGroup')}
            <input
              type="search"
              class="gh-input"
              value={model.search}
              autocomplete="off"
              onInput={(event) => model.lookup(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.preventDefault();
              }}
            />
          </label>
          {model.search.trim() &&
            model.error == null &&
            (model.matches?.length ? (
              <ul class="glass-panel max-h-56 divide-y divide-border-default overflow-y-auto rounded-lg">
                <For each={model.matches}>
                  {(item) => (
                    <li>
                      <button
                        type="button"
                        data-link-candidate={item.id}
                        class="grid w-full min-w-0 gap-0.5 px-3 py-2 text-start hover:bg-[var(--glass-hover)]"
                        onClick={() => model.select(item)}
                      >
                        <span class="font-medium">{item.name}</span>
                        <span class="text-fg-muted text-xs">
                          {item.path} · #{item.id}
                        </span>
                      </button>
                    </li>
                  )}
                </For>
              </ul>
            ) : (
              <p role="status" class="gh-hint">
                {t(
                  !model.matches
                    ? 'common.loading'
                    : project
                      ? 'teamLinks.noProjects'
                      : 'teamLinks.noGroups',
                )}
              </p>
            ))}
        </>
      )}
    </fieldset>
  );
}
