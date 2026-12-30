import { Show } from 'solid-js';
import { Magnifier } from '@/shared/lib/solid/icons';
import { supportsPopover } from '@/shared/ui/popup/model/position-panel';
import { Popup } from '@/shared/ui/popup/ui';
import type { Picker } from '../../../model/picker';
import { ChoiceList } from './choice-list';

export function SearchPanel(props: {
  id: string;
  label: string;
  placeholder: string;
  selected: string[];
  multiple?: boolean;
  picker: Picker;
}) {
  const { id, picker } = props;
  return (
    <Popup.Panel
      floating={supportsPopover}
      ariaLabel={props.label}
      className="mr-choices"
    >
      <div class="relative shrink-0 border-[var(--glass-border)] border-b p-2">
        <Magnifier className="start-4 mr-branch-icon" aria-hidden="true" />
        <input
          ref={(el) => queueMicrotask(() => el.focus({ preventScroll: true }))}
          class="gh-input mr-filter"
          type="search"
          role="combobox"
          aria-expanded="true"
          aria-autocomplete="list"
          aria-controls={id}
          aria-activedescendant={
            picker.visible().length ? `${id}-${picker.index()}` : undefined
          }
          aria-label={props.placeholder}
          placeholder={props.placeholder}
          value={picker.term()}
          onInput={(event) => picker.search(event.currentTarget.value)}
          onKeyDown={(event) => picker.keyDown(event)}
        />
      </div>
      <Show when={picker.open()}>
        <ChoiceList
          picker={picker}
          id={id}
          label={props.label}
          selected={props.selected}
          multiple={props.multiple}
        />
      </Show>
    </Popup.Panel>
  );
}
