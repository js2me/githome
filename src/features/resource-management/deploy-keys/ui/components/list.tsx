import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ChevronRight, Pencil, TrashBin } from '@/shared/lib/solid/icons';
import { DeployKeysVM } from '../../model/vm';
import { KeyBranches } from './branches';
import { KeyIdentity } from './identity';

export function KeyList() {
  const model = useViewModel(DeployKeysVM);
  const choose = () => model.pane === 'enable';
  return (
    <>
      <Show
        when={choose() ? model.available.length > 3 : model.report?.keys.length}
      >
        <div class="deploy-filter">
          <input
            class="gh-input"
            type="search"
            data-keys-filter
            value={choose() ? model.sourceQuery : model.query}
            placeholder={t('deployKeys.find')}
            title={t('deployKeys.search')}
            aria-label={t('deployKeys.search')}
            onInput={(event) => {
              if (choose()) model.sourceQuery = event.currentTarget.value;
              else model.query = event.currentTarget.value;
            }}
          />
          <Show when={!choose()}>
            <select
              class="gh-input"
              data-keys-access
              aria-label={t('deployKeys.keyHint')}
              value={model.filter}
              onChange={(event) => {
                model.filter = event.currentTarget.value as typeof model.filter;
              }}
            >
              <For each={['all', 'read', 'write', 'expired'] as const}>
                {(filter) => (
                  <option value={filter}>{t(`deployKeys.${filter}`)}</option>
                )}
              </For>
            </select>
          </Show>
        </div>
      </Show>
      <ul class="deploy-rows">
        <For
          each={model.filtered}
          fallback={
            <li role="status" class="gh-hint py-4 text-center">
              {t(
                choose() && !model.available.length
                  ? 'deployKeys.noAvailable'
                  : !choose() && !model.report?.keys.length
                    ? 'deployKeys.none'
                    : 'palette.noResults',
              )}
            </li>
          }
        >
          {(entry) => (
            <li
              data-deploy-id={entry.id}
              data-recent={
                (!choose() && model.resultId === entry.id) || undefined
              }
            >
              <div class="grid min-w-0 gap-1.5">
                <KeyIdentity entry={entry} full />
                {!choose() && <KeyBranches id={entry.id} />}
              </div>
              <div class="flex flex-wrap items-center justify-end gap-1">
                <Show
                  when={!choose()}
                  fallback={
                    <button
                      type="button"
                      class="gh-btn gh-btn-sm"
                      data-key-select
                      onClick={() => model.selectSource(entry)}
                      disabled={!model.editable}
                    >
                      {t('deployKeys.attach')}
                      <ChevronRight aria-hidden="true" />
                    </button>
                  }
                >
                  <button
                    type="button"
                    class="gh-btn gh-btn-icon"
                    data-key-edit
                    aria-label={`${t('deployKeys.edit')} · ${entry.title}`}
                    title={t('deployKeys.edit')}
                    disabled={!model.editable}
                    onClick={() => model.start('edit', entry)}
                  >
                    <Pencil aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    class="gh-btn gh-btn-icon gh-btn-quiet"
                    data-key-remove
                    aria-label={`${t('deployKeys.remove')} · ${entry.title}`}
                    title={t('deployKeys.remove')}
                    disabled={!model.editable}
                    onClick={() => model.start('remove', entry)}
                  >
                    <TrashBin aria-hidden="true" />
                  </button>
                </Show>
              </div>
            </li>
          )}
        </For>
      </ul>
    </>
  );
}
