import {
  defaultRangeExtractor,
  useWindowVirtualizer,
} from '@tanstack/react-virtual';
import { observer } from 'mobx-react-lite';
import { codeFontSizeKey } from '@/shared/lib/code-view-preferences';
import type { FileGitDiff } from '../../model/file-git-diff';
import { DiffRowFrame } from './diff-row-frame';

export const VirtualizedDiffBody = observer(
  ({ file }: { file: FileGitDiff }) => {
    const { navigation } = file;
    const rows = file.rows.baseVirtualRows;
    const fontSize = codeFontSizeKey.value;
    const lineHeight = fontSize * 1.6;
    const pinned = file.rows.pinnedIndices;
    const virtualizer = useWindowVirtualizer<HTMLDivElement>({
      count: rows.length,
      estimateSize: (index) => {
        const row = rows[index];
        if (!row || row.type === 'line') return lineHeight;
        return row.estimatedHeight;
      },
      getItemKey: file.rows.getItemKey,
      overscan: 24,
      rangeExtractor: (range) => {
        const visible = defaultRangeExtractor(range);
        return pinned.size
          ? [...new Set([...visible, ...pinned])].sort((a, b) => a - b)
          : visible;
      },
      scrollMargin: navigation.scrollMargin,
    });

    return (
      <div
        ref={navigation.getViewportRef(virtualizer)}
        className="diff-viewport git-diff-rows w-full"
      >
        <div
          className="relative w-full"
          style={{
            height: `${virtualizer.getTotalSize()}px`,
            width: '100%',
            position: 'relative',
          }}
        >
          {virtualizer.getVirtualItems().map((virtualRow) => {
            const row = rows[virtualRow.index];

            return (
              <div
                key={row.id}
                data-index={virtualRow.index}
                ref={virtualizer.measureElement}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  transform: `translateY(${virtualRow.start - navigation.scrollMargin}px)`,
                }}
              >
                <DiffRowFrame row={row} index={virtualRow.index} file={file} />
              </div>
            );
          })}
        </div>
      </div>
    );
  },
);
