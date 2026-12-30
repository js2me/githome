import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, createUniqueId, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ChevronDown } from '@/shared/lib/solid/icons';
import type { CommitFilters } from '../../../../model/remote/history/filters';
import { FilesPageVM } from '../../../../model/vm';
import { HistoryEntry } from './history-entry';
import './history.css';

export function HistoryList(props: { initial: CommitFilters }) {
  const model = useViewModel(FilesPageVM);
  const ops = model.operations;
  const initial = props.initial;
  const [draft, setDraft] = createSignal(initial);
  const update = (value: Partial<CommitFilters>) =>
    setDraft((old) => ({ ...old, ...value }));
  const reset = () => {
    const blank = { ref: initial.ref, path: '' };
    setDraft(blank);
    setExpanded(false);
    void ops.filterHistory(blank);
  };
  const list = createUniqueId();
  const additional = () =>
    [
      draft().author,
      draft().since,
      draft().until,
      draft().firstParent,
      draft().path && draft().follow === false,
    ].filter(Boolean).length;
  const narrow = () => window.matchMedia('(max-width: 36rem)').matches;
  const [expanded, setExpanded] = createSignal(!!additional() && !narrow());
  return (
    <div class="repository-history">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void ops.filterHistory(draft())?.then(() => {
            if (!ops.error && narrow()) setExpanded(false);
          });
        }}
      >
        <fieldset disabled={ops.busy}>
          <div class="repository-history-main">
            <label class="gh-field">
              {t('commits.ref')}
              <input
                class="gh-input font-mono"
                name="ref"
                required
                value={draft().ref}
                onInput={(event) => update({ ref: event.currentTarget.value })}
                spellcheck={false}
                autocomplete="off"
                list={list}
                data-initial-focus
              />
              <datalist id={list}>
                <For each={model.branchOptions}>
                  {(branch) => <option value={branch.name} />}
                </For>
              </datalist>
            </label>
            <label class="gh-field">
              {t('files.path')}
              <input
                class="gh-input font-mono"
                name="path"
                value={draft().path}
                onInput={(event) => update({ path: event.currentTarget.value })}
                spellcheck={false}
                autocomplete="off"
                placeholder={t('commits.allFiles')}
              />
            </label>
          </div>
          <div class="repository-history-more" hidden={!expanded()}>
            <div class="repository-history-extra">
              <label class="gh-field">
                {t('analytics.author')}
                <input
                  class="gh-input"
                  name="author"
                  value={draft().author ?? ''}
                  placeholder={t('commits.authorHint')}
                  onInput={(event) =>
                    update({ author: event.currentTarget.value })
                  }
                />
              </label>
              <label class="gh-field">
                {t('commits.since')}
                <input
                  type="date"
                  name="since"
                  class="gh-input"
                  value={draft().since ?? ''}
                  onInput={(event) =>
                    update({ since: event.currentTarget.value })
                  }
                />
              </label>
              <label class="gh-field">
                {t('commits.until')}
                <input
                  type="date"
                  name="until"
                  class="gh-input"
                  value={draft().until ?? ''}
                  onInput={(event) =>
                    update({ until: event.currentTarget.value })
                  }
                />
              </label>
            </div>
            <div class="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
              <label class="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="first-parent"
                  class="accent-brand"
                  checked={!!draft().firstParent}
                  onChange={(event) =>
                    update({ firstParent: event.currentTarget.checked })
                  }
                />
                {t('commits.firstParent')}
              </label>
              <Show when={draft().path}>
                <label class="flex items-center gap-2">
                  <input
                    type="checkbox"
                    name="follow"
                    class="accent-brand"
                    checked={draft().follow !== false}
                    onChange={(event) =>
                      update({ follow: event.currentTarget.checked })
                    }
                  />
                  {t('commits.follow')}
                </label>
              </Show>
            </div>
          </div>
          <div class="repository-history-actions">
            <button
              type="button"
              class="gh-btn gh-btn-quiet gh-btn-sm me-auto"
              aria-expanded={expanded()}
              onClick={() => setExpanded(!expanded())}
            >
              {t('mrFilters.filters')}
              <Show when={additional()}>
                {(n) => <span class="repository-count">{n()}</span>}
              </Show>
              <ChevronDown
                aria-hidden="true"
                className={expanded() ? 'rotate-180' : ''}
              />
            </button>
            <button
              type="button"
              class="gh-btn gh-btn-quiet gh-btn-sm"
              onClick={reset}
            >
              {t('mrFilters.reset')}
            </button>
            <button type="submit" class="gh-btn gh-btn-primary gh-btn-sm">
              {t('mrFilters.apply')}
            </button>
          </div>
        </fieldset>
      </form>
      <Show when={!ops.busy && !ops.error && !ops.history.length}>
        <p class="gh-hint py-5 text-center">{t('files.noCommitsFound')}</p>
      </Show>
      <ol>
        <For each={ops.history}>
          {(commit) => <HistoryEntry commit={commit} />}
        </For>
      </ol>
      <Show when={ops.hasMore}>
        <button
          type="button"
          class="gh-btn mt-3 w-full"
          disabled={ops.busy}
          onClick={() => void ops.loadMore()}
        >
          {t('environments.loadMore')}
        </button>
      </Show>
    </div>
  );
}
