import { useId } from 'react';

type RadioToggleProps<T extends string> = {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
};

export function RadioToggle<T extends string>({
  label,
  value,
  options,
  onChange,
}: RadioToggleProps<T>) {
  const name = useId();

  return (
    <fieldset className="m-0 inline-flex min-w-0 max-w-full flex-wrap gap-0.5 rounded-lg border border-[var(--glass-border)] bg-[var(--glass-hover)] p-0.5">
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <label key={option.value} className="relative flex cursor-pointer">
          <input
            className="peer sr-only"
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
          />
          <span className="select-none rounded-md px-3 py-1.5 font-medium text-fg-muted text-sm hover:text-fg-default peer-checked:bg-[var(--glass-selected)] peer-checked:text-[var(--glass-accent)] peer-focus-visible:outline-2 peer-focus-visible:outline-[var(--glass-accent)] peer-focus-visible:outline-offset-1">
            {option.label}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
