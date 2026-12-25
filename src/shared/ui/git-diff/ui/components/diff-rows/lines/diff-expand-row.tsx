import { createMemo } from 'solid-js';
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
  const isBetweenGap = createMemo(() => props.gap.id.startsWith('between:'));
  return (
    <div
      class={cn(
        diffGridClassName,
        'git-diff-expand-row',
        props.hunkHeader && 'git-diff-expand-row--collapsed-hunk',
        props.split && 'git-diff-expand-row--split',
      )}
    >
      <div class="git-diff-expand-gutter">
        {(props.gap.direction === 'down' || isBetweenGap()) && (
          <ExpandIconButton
            title={getChunkExpandTooltip('down', props.expandState, props.gap)}
            isLoading={props.isLoading}
            onClick={() => props.onExpand(props.gap, 'chunk-down')}
          >
            <ArrowDownToLine />
          </ExpandIconButton>
        )}
        {(props.gap.direction === 'up' || isBetweenGap()) && (
          <ExpandIconButton
            title={getChunkExpandTooltip('up', props.expandState, props.gap)}
            isLoading={props.isLoading}
            onClick={() => props.onExpand(props.gap, 'chunk-up')}
          >
            <ArrowUpToLine />
          </ExpandIconButton>
        )}
      </div>
      {props.hunkHeader ? (
        <div class="git-diff-expand-hunk">{props.hunkHeader}</div>
      ) : (
        <div class="git-diff-expand-label">
          {getExpandBarLabel(props.gap, props.expandState)}
        </div>
      )}
    </div>
  );
};
