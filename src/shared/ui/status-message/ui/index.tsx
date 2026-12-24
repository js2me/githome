import { type JSX, mergeProps } from 'solid-js';
import { cn } from '@/shared/lib/cn';
export const StatusMessage = (_props: {
  error?: boolean;
  className?: string;
  children: JSX.Element;
}) => {
  const _values = mergeProps(
    {
      error: false,
    },
    _props,
  );
  return (
    <div
      role={_values.error ? 'alert' : 'status'}
      class={cn(
        'glass-panel mt-5 rounded-xl px-4 py-3.5 text-sm',
        _values.error
          ? 'border-red-200 bg-red-50/85 text-red-700 dark:border-red-900 dark:bg-red-950/85 dark:text-red-300'
          : 'text-fg-muted',
        _values.className,
      )}
    >
      {_values.children}
    </div>
  );
};
