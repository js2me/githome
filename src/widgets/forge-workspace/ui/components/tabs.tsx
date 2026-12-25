import { For } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { type MessageKey, t } from '@/shared/lib/i18n';

export const ForgeTabs = <T extends string | boolean>(props: {
  label: string;
  tabs: readonly (readonly [T, MessageKey])[];
  value: T;
  onSelect: (value: T) => void;
}) => {
  return (
    <div
      role="group"
      aria-label={props.label}
      class="flex flex-wrap items-center gap-1"
    >
      <For each={props.tabs}>
        {([value, label]) => (
          <button
            class={cn(
              'cursor-pointer rounded-lg px-3 py-2 font-semibold text-sm transition-colors',
              props.value === value
                ? 'bg-[var(--glass-selected)] text-[var(--glass-accent)]'
                : 'text-fg-muted hover:bg-[var(--glass-hover)] hover:text-fg-default',
            )}
            aria-pressed={props.value === value}
            type="button"
            onClick={() => props.onSelect(value)}
          >
            {t(label)}
          </button>
        )}
      </For>
    </div>
  );
};
