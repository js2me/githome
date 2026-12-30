import { createMemo, createUniqueId, For, type JSX } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Pencil, Plus } from '@/shared/lib/solid/icons';
import { Popup } from '@/shared/ui/popup/ui';
import { type Choice, createPicker, toggleChoice } from '../../../model/picker';
import { ChoiceName } from './choice-name';
import { SearchPanel } from './search-panel';

export function MetadataField(props: {
  label: string;
  icon: JSX.Element;
  placeholder: string;
  choices: Choice[];
  selected: Choice[];
  onChange: (selected: Choice[]) => void;
  multiple?: boolean;
  loading: boolean;
  failed: boolean;
}) {
  const options = createMemo(() => {
    const choices = new Map(props.choices.map((item) => [item.id, item]));
    for (const item of props.selected)
      if (!choices.has(item.id)) choices.set(item.id, item);
    return choices;
  });
  const selected = createMemo(() => props.selected.map((item) => item.id));
  const picker = createPicker(
    () => [...options().values()],
    (item) => {
      const ids = toggleChoice(selected(), item.id, !!props.multiple);
      props.onChange(ids.map((id) => options().get(id)!));
      if (!props.multiple) {
        picker.close();
        trigger.focus({ preventScroll: true });
      }
    },
  );
  const id = createUniqueId();
  let trigger!: HTMLButtonElement;
  return (
    <Popup isOpen={picker.open()} onClose={picker.close}>
      <Popup.Trigger>
        {(ref) => (
          <button
            type="button"
            ref={(element) => {
              trigger = element;
              ref(element);
            }}
            class="mr-meta-trigger"
            aria-haspopup="dialog"
            aria-expanded={picker.open()}
            aria-label={props.label}
            aria-describedby={`${id}-selection`}
            disabled={props.loading || props.failed}
            onClick={() => (picker.open() ? picker.close() : picker.search(''))}
          >
            <span class="mr-meta-label">
              {props.icon}
              {props.label}
              <span aria-hidden="true" class="ms-auto">
                {selected().length ? <Pencil /> : <Plus />}
              </span>
            </span>
            <span id={`${id}-selection`} class="mr-meta-values">
              <For
                each={selected().map((id) => options().get(id)!)}
                fallback={
                  <span class="text-fg-muted">
                    {t(
                      props.failed
                        ? 'mrMetadata.loadError'
                        : props.loading
                          ? 'common.loading'
                          : 'issues.none',
                    )}
                  </span>
                }
              >
                {(item) => (
                  <span
                    class="inline-flex min-w-0 max-w-full items-center gap-1.5"
                    title={item.name}
                  >
                    <ChoiceName item={item} compact />
                  </span>
                )}
              </For>
            </span>
          </button>
        )}
      </Popup.Trigger>
      <SearchPanel
        id={id}
        picker={picker}
        label={props.label}
        placeholder={props.placeholder}
        selected={selected()}
        multiple={props.multiple}
      />
    </Popup>
  );
}
