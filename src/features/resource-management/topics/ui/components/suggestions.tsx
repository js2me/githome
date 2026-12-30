import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { TopicsVM } from '../../model/vm';

export function TopicSuggestions(props: {
  id: string;
  choose: (name: string) => void;
}) {
  const model = useViewModel(TopicsVM);
  const title = () =>
    t(model.input ? 'projectTopics.suggestions' : 'projectTopics.popular');
  return (
    <Show when={model.open}>
      <div
        class="rounded-md border border-border-default p-1"
        data-topic-suggestions
      >
        <p class="gh-hint px-2 py-1">{title()}</p>
        <div
          id={props.id}
          role="listbox"
          aria-label={title()}
          aria-busy={model.loading}
          class="grid max-h-44 min-w-0 gap-0.5 overflow-y-auto overscroll-contain"
        >
          <For each={model.suggestions}>
            {(item, index) => (
              <button
                type="button"
                data-suggest-topic={item.name}
                id={`${props.id}-${index()}`}
                role="option"
                tabindex="-1"
                aria-selected={model.active === index()}
                class="flex min-w-0 cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-start text-[13px] hover:bg-[var(--glass-hover)] aria-selected:bg-[var(--glass-selected)] aria-selected:text-[var(--glass-accent)]"
                title={item.name}
                onPointerDown={(e) => {
                  if (e.pointerType === 'mouse') e.preventDefault();
                }}
                onClick={() => props.choose(item.name)}
              >
                <span class="min-w-0 truncate">
                  <bdi>{item.name}</bdi>
                  {item.title && (
                    <span class="ms-1 text-fg-muted">
                      <bdi>{item.title}</bdi>
                    </span>
                  )}
                </span>
                {item.projects != null && (
                  <span
                    class="gh-hint ms-auto tabular-nums"
                    title={t('home.projects')}
                  >
                    {item.projects}
                  </span>
                )}
              </button>
            )}
          </For>
        </div>
        <Show
          when={
            !model.loading &&
            !model.error &&
            !model.suggestions.length &&
            !model.next
          }
        >
          <p class="gh-hint px-2 py-1" role="status">
            {t('management.noResults')}
          </p>
        </Show>
        {model.error && (
          <p role="status" class="gh-hint px-2 py-1">
            {t(model.error)}
          </p>
        )}
        {model.loading && (
          <p role="status" class="gh-hint px-2 py-1">
            {t('common.loading')}
          </p>
        )}
        <Show when={model.next && !model.loading}>
          <button
            class="gh-btn gh-btn-sm gh-btn-quiet"
            type="button"
            data-topic-more
            onClick={() => void model.load(model.next)}
          >
            {t(model.error ? 'common.retry' : 'home.showMore')}
          </button>
        </Show>
      </div>
    </Show>
  );
}
