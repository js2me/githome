import { withPropsViewModel } from 'mobx-view-model-solid';
import { createUniqueId, For, onCleanup, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Plus, Xmark } from '@/shared/lib/solid/icons';
import { TopicsVM } from '../model/vm';
import { TopicSuggestions } from './components/suggestions';

export const ProjectTopics = withPropsViewModel(TopicsVM, ({ model }) => {
  const id = createUniqueId();
  const hint = createUniqueId();
  let input!: HTMLInputElement;
  let root!: HTMLDivElement;
  const outside = (event: Event) => {
    // An option or the More button can be removed by its own click handler.
    if (model.open && !event.composedPath().includes(root)) model.dismiss();
  };
  document.addEventListener('click', outside);
  document.addEventListener('keyup', outside);
  onCleanup(() => {
    document.removeEventListener('click', outside);
    document.removeEventListener('keyup', outside);
  });
  const choose = (name: string) => {
    input.focus({ preventScroll: true });
    model.add(name);
  };
  const activeId = () =>
    model.active < 0 ? undefined : `${id}-${model.active}`;
  const keydown = (event: KeyboardEvent) => {
    if (event.isComposing || event.altKey || event.metaKey || event.ctrlKey)
      return;
    if (event.key === 'Enter') {
      event.preventDefault();
      choose(model.suggestions[model.active]?.name ?? model.input);
    } else if (event.key === 'Escape' && model.open) {
      event.preventDefault();
      event.stopPropagation();
      model.dismiss();
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      model.move(event.key === 'ArrowUp' ? -1 : 1);
      const active = activeId();
      if (active)
        document.getElementById(active)?.scrollIntoView({ block: 'nearest' });
    }
  };
  return (
    <>
      <div
        ref={root}
        class="grid min-w-0 gap-2"
        classList={{
          'gh-dialog-body min-h-0 overflow-y-auto overscroll-contain':
            model.filter,
        }}
        data-topic-input
      >
        <Show when={!model.filter}>
          <input
            name="topicValues"
            type="hidden"
            value={model.selected.join(',')}
          />
        </Show>
        <div class="flex min-w-0 items-end gap-1.5">
          <label class="gh-field min-w-0 flex-1">
            {t(model.filter ? 'projectTopics.find' : 'management.topics')}
            <input
              type="text"
              ref={input}
              name="topics"
              class="gh-input"
              role="combobox"
              aria-expanded={model.open}
              aria-activedescendant={activeId()}
              aria-autocomplete="list"
              aria-controls={model.open ? id : undefined}
              aria-describedby={hint}
              aria-invalid={model.overLimit}
              autocomplete="off"
              spellcheck={false}
              autocapitalize="off"
              placeholder={t(
                model.filter ? 'projectTopics.find' : 'projectTopics.search',
              )}
              value={model.input}
              onFocus={model.show}
              onClick={model.show}
              onInput={(event) => model.change(event.currentTarget.value)}
              onKeyDown={keydown}
            />
          </label>
          <button
            type="button"
            class="gh-btn gh-btn-icon"
            aria-label={t('projectTopics.add')}
            title={t('projectTopics.add')}
            data-topic-add
            disabled={!model.input.trim()}
            onClick={() => choose(model.input)}
          >
            <Plus aria-hidden="true" />
          </button>
        </div>
        <TopicSuggestions id={id} choose={choose} />
        <Show when={model.selected.length}>
          <div
            class="flex min-w-0 flex-wrap items-center gap-1"
            aria-label={t('management.topics')}
          >
            <For each={model.selected}>
              {(name) => (
                <button
                  type="button"
                  class="gh-btn gh-btn-sm max-w-full"
                  data-remove-topic={name}
                  aria-label={t('projectTopics.remove', { name })}
                  title={t('projectTopics.remove', { name })}
                  onClick={() => {
                    input.focus({ preventScroll: true });
                    model.remove(name);
                  }}
                >
                  <bdi class="truncate">{name}</bdi>
                  <Xmark className="size-3 shrink-0" aria-hidden="true" />
                </button>
              )}
            </For>
          </div>
        </Show>
        {model.overLimit && (
          <p class="gh-error" role="alert">
            {t('projectTopics.limit')}
          </p>
        )}
        <p class="gh-hint" id={hint}>
          {t('projectTopics.hint')}{' '}
          {t(model.filter ? 'projectTopics.all' : 'projectTopics.public')}
        </p>
      </div>
      <Show when={model.filter}>
        <footer class="gh-dialog-foot">
          <button
            type="button"
            data-topic-clear
            class="gh-btn gh-btn-quiet me-auto"
            disabled={!model.names.length}
            onClick={model.clear}
          >
            {t('projectTopics.clear')}
          </button>
          <button
            type="button"
            class="gh-btn"
            onClick={() => model.payload.cancel?.()}
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            data-topic-apply
            class="gh-btn gh-btn-primary"
            disabled={!model.current || model.overLimit}
            onClick={model.apply}
          >
            {t('projectTopics.apply')}
          </button>
        </footer>
      </Show>
    </>
  );
});
