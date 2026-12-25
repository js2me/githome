import type { JSX } from 'solid-js';
import { cn } from '@/shared/lib/cn';
export const LoadingState = (props: {
  className?: string;
  children: JSX.Element;
}) => {
  return (
    <div
      role="status"
      class={cn(
        'glass-panel flex min-h-52 flex-col items-center justify-center gap-3 rounded-2xl p-8',
        props.className,
      )}
    >
      <div
        class="size-6 rounded-full border-2 border-[var(--glass-border)] border-t-[var(--glass-accent)] motion-safe:animate-spin"
        aria-hidden="true"
      />
      <p class="text-fg-muted text-sm">{props.children}</p>
    </div>
  );
};
