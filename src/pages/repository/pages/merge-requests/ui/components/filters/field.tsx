import { useViewModel } from 'mobx-view-model-solid';
import { createUniqueId, For, Show } from 'solid-js';
import {
  type Choice,
  createPicker,
} from '@/features/manage-merge-request/model/picker';
import { ChoiceList } from '@/features/manage-merge-request/ui/components/picker/choice-list';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { ChevronDown, Xmark } from '@/shared/lib/solid/icons';
import { supportsPopover } from '@/shared/ui/popup/model/position-panel';
import { Popup } from '@/shared/ui/popup/ui';
import {
  createFilterChoices,
  type FilterFieldName,
} from '../../../model/filters/options';
import { MergeRequestsPageVM } from '../../../model/vm';

export function FilterField(props: {
  name: FilterFieldName;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  labels?: string[];
  toggleLabel?: (name: string) => void;
}) {
  const model = useViewModel(MergeRequestsPageVM);
  const projectId = model.projectId;
  const connection = model.globals.stores.settings.activeConnection;
  if (!projectId || !connection) return null;
  const inputId = createUniqueId();
  const listId = createUniqueId();
  let input!: HTMLInputElement;
  const choose = (item: Choice) => {
    if (props.toggleLabel) {
      props.toggleLabel(item.id);
      props.onChange('');
      picker.search('');
    } else {
      props.onChange(item.id);
      picker.close();
    }
    input.focus({ preventScroll: true });
  };
  const results = createFilterChoices(
    { projectId, connection },
    props.name,
    (): string | null => (picker.open() ? picker.term() : null),
  );
  const picker = createPicker(results.choices, choose);

  return (
    <div class="gh-field content-start">
      <label for={inputId}>{props.label}</label>
      <Popup isOpen={picker.open()} onClose={picker.close}>
        <Popup.Trigger>
          {(ref) => (
            <div class="relative">
              <input
                id={inputId}
                ref={(element) => {
                  input = element;
                  bindElement(element, () => ref);
                }}
                class="gh-input truncate pe-9"
                name={props.name}
                role="combobox"
                aria-controls={
                  picker.open() && results.status() === 'ready'
                    ? listId
                    : undefined
                }
                aria-expanded={picker.open()}
                aria-autocomplete="list"
                aria-activedescendant={
                  picker.open() && picker.visible().length
                    ? `${listId}-${picker.index()}`
                    : undefined
                }
                value={props.value}
                placeholder={props.placeholder}
                autocomplete="off"
                autocapitalize="off"
                spellcheck={false}
                onClick={() => picker.search('')}
                onInput={({ currentTarget }) => {
                  props.onChange(currentTarget.value);
                  picker.search(currentTarget.value);
                }}
                onKeyDown={(event) => {
                  if (
                    event.key === 'Enter' &&
                    !event.isComposing &&
                    picker.open() &&
                    !picker.visible().length
                  ) {
                    event.preventDefault();
                    picker.close();
                    return;
                  }
                  picker.keyDown(event);
                }}
              />
              <Show
                when={props.value}
                fallback={
                  <ChevronDown
                    className="pointer-events-none absolute end-2.5 top-1/2 size-4 -translate-y-1/2 text-fg-muted"
                    aria-hidden="true"
                  />
                }
              >
                <button
                  type="button"
                  class="absolute inset-y-0 end-0 grid w-9 cursor-pointer place-items-center rounded-md text-fg-muted hover:text-fg-default"
                  aria-label={t('mrFilters.clear', { value: props.label })}
                  onClick={() => {
                    props.onChange('');
                    input.focus({ preventScroll: true });
                    picker.close();
                  }}
                >
                  <Xmark aria-hidden="true" />
                </button>
              </Show>
            </div>
          )}
        </Popup.Trigger>
        <Popup.Panel
          floating={supportsPopover}
          ariaLabel={props.label}
          className="mr-choices"
        >
          <Show
            when={results.status() === 'ready'}
            fallback={
              <p role="status" class="p-3 text-fg-muted">
                {t(
                  results.status() === 'failed'
                    ? 'mrFilters.manual'
                    : 'common.loading',
                )}
              </p>
            }
          >
            <ChoiceList
              picker={picker}
              id={listId}
              label={props.label}
              selected={props.labels ?? [props.value]}
              multiple={!!props.labels}
            />
          </Show>
        </Popup.Panel>
      </Popup>
      <Show when={props.labels?.length}>
        <div class="flex min-w-0 flex-wrap gap-1">
          <For each={props.labels}>
            {(label) => (
              <button
                type="button"
                class="gh-btn gh-btn-sm max-w-full"
                aria-label={t('mrFilters.clear', { value: label })}
                onClick={() => props.toggleLabel?.(label)}
              >
                <span class="truncate">{label}</span>
                <Xmark aria-hidden="true" />
              </button>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}
