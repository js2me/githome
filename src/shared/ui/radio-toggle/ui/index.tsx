import { createUniqueId, For } from 'solid-js';
import { type MessageKey, t } from '@/shared/lib/i18n';

type RadioToggleProps<T extends string> = {
  label: string;
  value: T;
  options: readonly (readonly [T, MessageKey])[];
  onChange: (value: T) => void;
};
export function RadioToggle<T extends string>(props: RadioToggleProps<T>) {
  const name = createUniqueId();
  return (
    <fieldset class="m-0 inline-flex min-w-0 max-w-full flex-wrap gap-0.5 rounded-lg border border-[var(--glass-border)] bg-[var(--glass-hover)] p-0.5">
      <legend class="sr-only">{props.label}</legend>
      <For each={props.options}>
        {([value, label]) => (
          <label class="relative flex cursor-pointer">
            <input
              class="peer sr-only"
              type="radio"
              name={name}
              value={value}
              checked={props.value === value}
              onChange={() => props.onChange(value)}
            />
            <span class="select-none rounded-md px-3 py-1.5 font-medium text-fg-muted text-sm hover:text-fg-default peer-checked:bg-[var(--glass-selected)] peer-checked:text-[var(--glass-accent)] peer-focus-visible:outline-2 peer-focus-visible:outline-[var(--glass-accent)] peer-focus-visible:outline-offset-1">
              {t(label)}
            </span>
          </label>
        )}
      </For>
    </fieldset>
  );
}
