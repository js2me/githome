import { createMemo, mergeProps } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import type {
  DiffExpandGap,
  DiffExpandMode,
  DiffExpandState,
} from '@/shared/lib/diff/expand-diff-context';
import {
  getChunkExpandTooltip,
  getExpandBarLabel,
} from '@/shared/lib/diff/expand-diff-context';
import { ArrowDownToLine, ArrowUpToLine } from '@/shared/lib/solid/icons';
import { diffGridClassName } from '../grid-class';
import { ExpandIconButton } from './expand-icon-button';
export const DiffExpandRow = (props: {
  gap: DiffExpandGap;
  expandState: DiffExpandState;
  isLoading: boolean;
  onExpand: (gap: DiffExpandGap, mode: DiffExpandMode) => void;
  hunkHeader?: string;
  split?: boolean;
}) => {
  const values = mergeProps(
    {
      split: false,
    },
    props,
  );
  const isBetweenGap = createMemo(() => values.gap.id.startsWith('between:'));
  const showUp = () => values.gap.direction === 'up' || isBetweenGap();
  const showDown = () => values.gap.direction === 'down' || isBetweenGap();
  return (
    <div
      class={cn(
        diffGridClassName,
        'git-diff-expand-row',
        values.hunkHeader && 'git-diff-expand-row--collapsed-hunk',
        values.split && 'git-diff-expand-row--split',
      )}
    >
      <div class="git-diff-expand-gutter">
        {showDown() && (
          <ExpandIconButton
            title={getChunkExpandTooltip(
              'down',
              values.expandState,
              values.gap,
            )}
            isLoading={values.isLoading}
            onClick={() => values.onExpand(values.gap, 'chunk-down')}
          >
            <ArrowDownToLine />
          </ExpandIconButton>
        )}
        {showUp() && (
          <ExpandIconButton
            title={getChunkExpandTooltip('up', values.expandState, values.gap)}
            isLoading={values.isLoading}
            onClick={() => values.onExpand(values.gap, 'chunk-up')}
          >
            <ArrowUpToLine />
          </ExpandIconButton>
        )}
      </div>
      {values.hunkHeader ? (
        <div class="git-diff-expand-hunk">{values.hunkHeader}</div>
      ) : (
        <div class="git-diff-expand-label">
          {getExpandBarLabel(values.gap, values.expandState)}
        </div>
      )}
    </div>
  );
};
