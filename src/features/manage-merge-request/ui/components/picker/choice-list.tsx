import { createEffect, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Check } from '@/shared/lib/solid/icons';
import type { Picker } from '../../../model/picker';
import { ChoiceName } from './choice-name';

export function ChoiceList(props: {
  picker: Picker;
  id: string;
  label: string;
  selected: string[];
  multiple?: boolean;
}) {
  const { picker } = props;
  let list!: HTMLUListElement;
  createEffect(() => {
    const index = picker.index();
    picker.term();
    queueMicrotask(() =>
      list.children[index]?.scrollIntoView({ block: 'nearest' }),
    );
  });
  return (
    <ul
      id={props.id}
      ref={list}
      role="listbox"
      aria-label={props.label}
      aria-multiselectable={props.multiple}
      class="min-h-0 overflow-y-auto overscroll-contain p-1"
      onScroll={({ currentTarget: el }) => {
        if (el.scrollHeight - el.clientHeight - el.scrollTop < 80)
          picker.more();
      }}
    >
      <For
        each={picker.visible()}
        fallback={
          <li role="presentation" class="p-3 text-fg-muted">
            {t('mrMetadata.noMatches')}
          </li>
        }
      >
        {(item, index) => (
          <li
            id={`${props.id}-${index()}`}
            role="option"
            aria-selected={props.selected.includes(item.id)}
            class="mr-choice"
            classList={{ 'is-active': picker.index() === index() }}
            onMouseDown={(event) => event.preventDefault()}
            onMouseMove={() => picker.setIndex(index())}
            onClick={() => picker.select(item)}
          >
            <ChoiceName item={item} />
            <Show when={props.selected.includes(item.id)}>
              <Check
                className="ms-auto size-4 shrink-0 text-[var(--glass-accent)]"
                aria-hidden="true"
              />
            </Show>
          </li>
        )}
      </For>
    </ul>
  );
}
