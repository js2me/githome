import { createUniqueId } from 'solid-js';

type RadioToggleProps<T extends string> = {
  label: string;
  value: T;
  options: readonly {
    value: T;
    label: string;
  }[];
  onChange: (value: T) => void;
};
export function RadioToggle<T extends string>(_props: RadioToggleProps<T>) {
  const name = createUniqueId();
  return (
    <fieldset class="m-0 inline-flex min-w-0 max-w-full flex-wrap gap-0.5 rounded-lg border border-[var(--glass-border)] bg-[var(--glass-hover)] p-0.5">
      <legend class="sr-only">{_props.label}</legend>
      {_props.options.map((option) => (
        <label class="relative flex cursor-pointer">
          <input
            class="peer sr-only"
            type="radio"
            name={name}
            value={option.value}
            checked={_props.value === option.value}
            onChange={() => _props.onChange(option.value)}
          />
          <span class="select-none rounded-md px-3 py-1.5 font-medium text-fg-muted text-sm hover:text-fg-default peer-checked:bg-[var(--glass-selected)] peer-checked:text-[var(--glass-accent)] peer-focus-visible:outline-2 peer-focus-visible:outline-[var(--glass-accent)] peer-focus-visible:outline-offset-1">
            {option.label}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
