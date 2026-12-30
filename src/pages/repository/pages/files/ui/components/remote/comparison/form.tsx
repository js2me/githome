import { useViewModel } from 'mobx-view-model-solid';
import { createUniqueId, For, onCleanup, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import {
  ArrowRightArrowLeft,
  CodeFork,
  Magnifier,
} from '@/shared/lib/solid/icons';
import { ComparisonInput } from '../../../../model/remote/comparison/input';
import { FilesPageVM } from '../../../../model/vm';

export function ComparisonForm() {
  const model = useViewModel(FilesPageVM);
  const ops = model.operations;
  const controller = new AbortController();
  const refs = new ComparisonInput(
    model,
    AbortSignal.any([model.unmountSignal, controller.signal]),
  );
  onCleanup(() => controller.abort());
  const directory = refs.directory;
  return (
    <form
      class="repository-compare-form"
      onSubmit={(event) => {
        event.preventDefault();
        void refs.compare(new FormData(event.currentTarget).has('straight'));
      }}
    >
      <fieldset class="grid min-w-0 gap-3" disabled={ops.busy}>
        <Show when={refs.expanded && directory}>
          <div class="repository-compare-search">
            <label class="repository-compare-search-field">
              <Magnifier className="size-4" aria-hidden="true" />
              <input
                type="search"
                class="gh-input min-w-0 flex-1"
                name="fork"
                placeholder={t('forks.search')}
                aria-label={t('forks.search')}
                value={directory?.search}
                onInput={(event) =>
                  directory?.change('search', event.currentTarget.value)
                }
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.preventDefault();
                }}
              />
            </label>
            <Show when={directory?.loading}>
              <span role="status" class="gh-hint">
                {t('common.loading')}
              </span>
            </Show>
            <Show when={directory?.failed}>
              <span role="alert" class="gh-error">
                {t('forks.listFailed')}
              </span>
            </Show>
            <Show
              when={
                !directory?.loading &&
                !directory?.failed &&
                !directory?.items.length &&
                !refs.upstream
              }
            >
              <span role="status" class="gh-hint">
                {t('forks.empty')}
              </span>
            </Show>
            <Show
              when={
                !directory?.loading && (directory?.failed || directory?.more)
              }
            >
              <button
                type="button"
                class="gh-btn gh-btn-sm"
                data-more-forks
                onClick={() => void directory?.load()}
              >
                {t(
                  directory?.failed ? 'common.retry' : 'environments.loadMore',
                )}
              </button>
            </Show>
          </div>
        </Show>
        <div class="repository-comparison">
          <For each={['from', 'to'] as const}>
            {(side) => {
              const revision = refs[side];
              const suggestions = createUniqueId();
              return (
                <>
                  <Show when={side === 'to'}>
                    <button
                      type="button"
                      class="gh-btn gh-btn-icon gh-btn-quiet"
                      title={t('files.swap')}
                      aria-label={t('files.swap')}
                      onClick={refs.swap}
                    >
                      <ArrowRightArrowLeft aria-hidden="true" />
                    </button>
                  </Show>
                  <div class="grid min-w-0 gap-2">
                    <Show when={refs.expanded}>
                      <label class="gh-field">
                        {t(
                          side === 'from'
                            ? 'files.compareFromProject'
                            : 'files.compareToProject',
                        )}
                        <select
                          name={`${side}-project`}
                          class="gh-input"
                          value={String(revision.project.id)}
                          title={revision.project.fullPath}
                          onChange={(event) =>
                            refs.choose(side, Number(event.currentTarget.value))
                          }
                        >
                          <For each={refs.projects}>
                            {(project) => (
                              <option
                                value={project.id}
                                selected={project.id === revision.project.id}
                              >
                                {project.fullPath}
                              </option>
                            )}
                          </For>
                        </select>
                      </label>
                    </Show>
                    <label class="gh-field">
                      {t(side === 'from' ? 'files.from' : 'files.to')}
                      <input
                        name={side}
                        required
                        class="gh-input font-mono"
                        data-initial-focus={side === 'to' ? true : undefined}
                        value={revision.ref}
                        list={suggestions}
                        spellcheck={false}
                        autocomplete="off"
                        onInput={(event) => {
                          ops.clearComparison();
                          revision.setRef(event.currentTarget.value);
                        }}
                      />
                    </label>
                    <datalist id={suggestions}>
                      <For each={revision.options}>
                        {(item) => <option value={item.name} />}
                      </For>
                    </datalist>
                    <Show when={revision.branches.error}>
                      <span class="gh-hint">{t('mrFilters.manual')}</span>
                    </Show>
                  </div>
                </>
              );
            }}
          </For>
        </div>
        <div class="flex min-w-0 flex-wrap items-center gap-3">
          <Show when={directory}>
            <button
              type="button"
              class="gh-btn gh-btn-sm"
              data-compare-forks
              aria-expanded={refs.expanded}
              onClick={refs.toggle}
            >
              <CodeFork aria-hidden="true" />
              {t('files.compareForks')}
            </button>
          </Show>
          <label class="gh-hint me-auto flex min-w-0 items-center gap-2">
            <input
              type="checkbox"
              name="straight"
              class="accent-brand"
              onChange={ops.clearComparison}
            />
            {t('files.straight')}
          </label>
          <button
            class="gh-btn gh-btn-primary"
            type="submit"
            disabled={!refs.ready}
          >
            {t('files.compare')}
          </button>
        </div>
        <Show when={!refs.ready}>
          <p class="gh-hint">{t('files.chooseRefs')}</p>
        </Show>
      </fieldset>
    </form>
  );
}
