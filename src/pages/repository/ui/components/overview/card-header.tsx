import type { ComponentType, ReactNode } from 'react';

export const OverviewCardHeader = ({
  id,
  title,
  icon: Icon,
  action,
}: {
  id?: string;
  title: string;
  icon: ComponentType<{ className?: string }>;
  action?: ReactNode;
}) => (
  <header className="flex items-center justify-between gap-3 border-[var(--glass-border)] border-b px-4 py-2.5 [&>button]:min-h-6 [&>button]:px-2">
    <h3
      id={id}
      className="flex min-h-6 min-w-0 items-center gap-2 font-semibold text-sm"
    >
      <Icon className="size-4 shrink-0 text-fg-muted" aria-hidden />
      <span className="min-w-0 break-words">{title}</span>
    </h3>
    {action}
  </header>
);
