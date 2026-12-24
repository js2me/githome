import { mergeProps } from 'solid-js';
import { cva, type VariantProps } from 'yummies/css';
import { derived } from '@/shared/lib/solid/dom';
import {
  getMergeRequestState,
  getMergeRequestStateLabel,
  type MergeRequestStateSource,
} from '../../model/state';
export const mrStateBadgeVariants = cva(
  'inline-flex shrink-0 items-center rounded-full border font-semibold leading-none',
  {
    variants: {
      state: {
        draft:
          'border-[var(--glass-border)] bg-[var(--glass-control)] text-fg-muted',
        opened:
          'border-green-700/20 bg-green-100/55 text-green-800 dark:border-green-300/25 dark:bg-green-900/35 dark:text-green-300',
        merged:
          'border-blue-700/20 bg-blue-100/55 text-blue-700 dark:border-blue-300/25 dark:bg-blue-950/35 dark:text-blue-300',
        closed:
          'border-red-700/20 bg-red-100/55 text-red-800 dark:border-red-300/25 dark:bg-red-950/35 dark:text-red-300',
      },
      size: {
        sm: 'px-2 py-1 text-[11px]',
        md: 'px-2.5 py-1 text-[11px]',
      },
    },
    defaultVariants: {
      state: 'draft',
      size: 'sm',
    },
  },
);
export type MrStateBadgeState = NonNullable<
  VariantProps<typeof mrStateBadgeVariants>['state']
>;
export const getMrStateBadgeState = (state: string): MrStateBadgeState => {
  if (
    state === 'draft' ||
    state === 'opened' ||
    state === 'merged' ||
    state === 'closed'
  ) {
    return state;
  }
  return 'draft';
};
export const MrStateBadge = (_props: {
  mergeRequest: MergeRequestStateSource;
  size?: NonNullable<VariantProps<typeof mrStateBadgeVariants>['size']>;
}) => {
  const _values = mergeProps(
    {
      size: 'sm' as const,
    },
    _props,
  );
  const stateKey = derived(() => getMergeRequestState(_values.mergeRequest));
  return (
    <span
      class={mrStateBadgeVariants({
        state: getMrStateBadgeState(stateKey.value),
        size: _values.size,
      })}
    >
      {getMergeRequestStateLabel(stateKey.value)}
    </span>
  );
};
