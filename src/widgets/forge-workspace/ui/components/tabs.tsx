import { cn } from '@/shared/lib/cn';

interface Tab {
  label: string;
  active: boolean;
  onSelect: () => void;
}
export const ForgeTabs = (_props: { label: string; tabs: Tab[] }) => {
  return (
    <div
      role="group"
      aria-label={_props.label}
      class="flex flex-wrap items-center gap-1"
    >
      {_props.tabs.map((tab) => (
        <button
          class={cn(
            'cursor-pointer rounded-lg px-3 py-2 font-semibold text-sm transition-colors',
            tab.active
              ? 'bg-[var(--glass-selected)] text-[var(--glass-accent)]'
              : 'text-fg-muted hover:bg-[var(--glass-hover)] hover:text-fg-default',
          )}
          aria-pressed={tab.active}
          type="button"
          onClick={tab.onSelect}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
};
