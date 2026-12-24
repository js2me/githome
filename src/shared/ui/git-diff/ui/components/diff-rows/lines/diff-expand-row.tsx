import { mergeProps } from 'solid-js';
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
import { derived } from '@/shared/lib/solid/dom';
import { ArrowDownToLine, ArrowUpToLine } from '@/shared/lib/solid/icons';
import { diffGridClassName } from '../grid-class';
import { ExpandIconButton } from './expand-icon-button';
export const DiffExpandRow = (_props: {
  gap: DiffExpandGap;
  expandState: DiffExpandState;
  isLoading: boolean;
  onExpand: (gap: DiffExpandGap, mode: DiffExpandMode) => void;
  hunkHeader?: string;
  split?: boolean;
}) => {
  const _values = mergeProps(
    {
      split: false,
    },
    _props,
  );
  const isBetweenGap = derived(() => _values.gap.id.startsWith('between:'));
  const showUp = derived(
    () => _values.gap.direction === 'up' || isBetweenGap.value,
  );
  const showDown = derived(
    () => _values.gap.direction === 'down' || isBetweenGap.value,
  );
  return (
    <div
      class={cn(
        diffGridClassName,
        'git-diff-expand-row',
        _values.hunkHeader && 'git-diff-expand-row--collapsed-hunk',
        _values.split && 'git-diff-expand-row--split',
      )}
    >
      <div class="git-diff-expand-gutter">
        {showDown.value && (
          <ExpandIconButton
            title={getChunkExpandTooltip(
              'down',
              _values.expandState,
              _values.gap,
            )}
            isLoading={_values.isLoading}
            onClick={() => _values.onExpand(_values.gap, 'chunk-down')}
          >
            <ArrowDownToLine />
          </ExpandIconButton>
        )}
        {showUp.value && (
          <ExpandIconButton
            title={getChunkExpandTooltip(
              'up',
              _values.expandState,
              _values.gap,
            )}
            isLoading={_values.isLoading}
            onClick={() => _values.onExpand(_values.gap, 'chunk-up')}
          >
            <ArrowUpToLine />
          </ExpandIconButton>
        )}
      </div>
      {_values.hunkHeader ? (
        <div class="git-diff-expand-hunk">{_values.hunkHeader}</div>
      ) : (
        <div class="git-diff-expand-label">
          {getExpandBarLabel(_values.gap, _values.expandState)}
        </div>
      )}
    </div>
  );
};
