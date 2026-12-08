import { measureElement, useWindowVirtualizer } from '@tanstack/react-virtual';
import { observer } from 'mobx-react-lite';
import {
  codeFontSizeKey,
  wrapSourceCodeKey,
} from '@/shared/lib/code-view-preferences';
import type { FileGitDiff } from '../../../model/file-git-diff';
import { DiffRenderWindow } from './diff-render-window';

export const VirtualizedDiffBody = observer(
  ({ file }: { file: FileGitDiff }) => {
    const { navigation } = file;
    const rows = file.rows.baseVirtualRows;
    const fontSize = codeFontSizeKey.value;
    const lineHeight = fontSize * 1.6;
    const wrap = wrapSourceCodeKey.value;
    const formIndex = file.rows.commentForm?.index;
    const aiAnchor = file.ai?.lineAnchor?.endKey;
    const { scrollMargin } = navigation;
    const virtualizer = useWindowVirtualizer<HTMLDivElement>({
      count: rows.length,
      // Coalesce scroll updates with the file tree and other visible diffs.
      useFlushSync: false,
      observeElementOffset: navigation.rowScroll.observeOffset,
      // Keep the estimated body height on mount, but don't mount rows for the
      // wrong range before the body has a document position.
      getScrollElement: () => (scrollMargin === undefined ? null : window),
      estimateSize: (index) => {
        const row = rows[index];
        if (!row || row.type === 'line') return lineHeight;
        return row.estimatedHeight;
      },
      getItemKey: file.rows.getItemKey,
      overscan: 24,
      rangeExtractor: file.rows.extractVirtualRange,
      scrollMargin: scrollMargin ?? 0,
      measureElement: (element, entry, instance) =>
        entry?.borderBoxSize[0]?.blockSize ??
        measureElement(element, entry, instance),
    });

    const items = virtualizer.getVirtualItems();

    return (
      <div
        ref={navigation.getViewportRef(virtualizer)}
        className="diff-viewport git-diff-rows w-full"
      >
        <div
          ref={navigation.rowScroll.getWindowRef(items, scrollMargin ?? 0)}
          className="git-diff-virtual-rows"
          style={{ height: `${virtualizer.getTotalSize()}px` }}
        >
          <DiffRenderWindow
            file={file}
            rows={rows}
            items={items}
            virtualizer={virtualizer}
            scrollMargin={scrollMargin ?? 0}
            formIndex={formIndex}
            aiAnchor={aiAnchor}
            wrap={wrap}
          />
        </div>
      </div>
    );
  },
);
