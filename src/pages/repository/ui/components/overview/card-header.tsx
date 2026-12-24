import type { Component, JSX } from 'solid-js';
export const OverviewCardHeader = (_props: {
  id?: string;
  title: string;
  icon: Component<{
    className?: string;
  }>;
  action?: JSX.Element;
}) => {
  const Icon = _props.icon;
  return (
    <header class="flex items-center justify-between gap-3 border-[var(--glass-border)] border-b px-4 py-2.5 [&>button]:min-h-6 [&>button]:px-2">
      <h3
        id={_props.id}
        class="flex min-h-6 min-w-0 items-center gap-2 font-semibold text-sm"
      >
        <Icon className="size-4 shrink-0 text-fg-muted" aria-hidden="true" />
        <span class="min-w-0 break-words">{_props.title}</span>
      </h3>
      {_props.action}
    </header>
  );
};
