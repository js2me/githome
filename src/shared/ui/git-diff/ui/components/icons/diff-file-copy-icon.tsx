import type { JSX } from 'solid-js';
import { cn } from '@/shared/lib/cn';
export const DiffFileCopyIcon = (_props: {
  children: JSX.Element;
  className?: string;
}) => {
  return (
    <svg
      aria-hidden="true"
      class={cn('size-4', _props.className)}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      {_props.children}
    </svg>
  );
};
