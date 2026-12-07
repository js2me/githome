import type { VirtualItem, Virtualizer } from '@tanstack/react-virtual';
import { memo } from 'react';
import type { VirtualDiffRow } from '@/shared/lib/diff/build-diff-virtual-rows';
import type { FileGitDiff } from '../../../model/file-git-diff';
import { DiffRowFrame } from './diff-row-frame';

interface Props {
  file: FileGitDiff;
  rows: VirtualDiffRow[];
  items: VirtualItem[];
  virtualizer: Virtualizer<Window, HTMLDivElement>;
  scrollMargin: number;
  formIndex?: number;
  aiAnchor?: string;
  wrap: boolean;
}

// The virtualizer still receives scroll offsets as usual. Skip reconciling the
// row elements while it can reuse the same buffered range and measurements.
export const DiffRenderWindow = memo(
  ({
    file,
    rows,
    items,
    virtualizer,
    scrollMargin,
    formIndex,
    aiAnchor,
    wrap,
  }: Props) =>
    items.map(({ index, key, start }) => {
      const row = rows[index];
      // Unwrapped source lines have a known height. Only measure dynamic rows.
      const measure =
        wrap ||
        row.type !== 'line' ||
        index === formIndex ||
        (aiAnchor !== undefined && row.lineKey === aiAnchor) ||
        virtualizer.itemSizeCache.has(key);

      return (
        <div
          key={row.id}
          data-index={index}
          data-diff-measure-row={measure ? '' : undefined}
          ref={measure ? virtualizer.measureElement : undefined}
          style={{ transform: `translateY(${start - scrollMargin}px)` }}
        >
          <DiffRowFrame row={row} index={index} file={file} />
        </div>
      );
    }),
);
