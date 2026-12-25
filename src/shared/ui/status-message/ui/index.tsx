import type { JSX } from 'solid-js';
import { cn } from '@/shared/lib/cn';
export const StatusMessage = (props: {
  error?: boolean;
  className?: string;
  children: JSX.Element;
}) => {
  return (
    <div
      role={props.error ? 'alert' : 'status'}
      class={cn(
        'glass-panel mt-5 rounded-xl px-4 py-3.5 text-sm',
        props.error
          ? 'border-red-200 bg-red-50/85 text-red-700 dark:border-red-900 dark:bg-red-950/85 dark:text-red-300'
          : 'text-fg-muted',
        props.className,
      )}
    >
      {props.children}
    </div>
  );
};
