import {
  createWindowVirtualizer,
  measureElement,
} from '@tanstack/solid-virtual';
import {
  codeFontSizeKey,
  wrapSourceCodeKey,
} from '@/shared/lib/code-view-preferences';
import { bindElement, derived } from '@/shared/lib/solid/dom';
import type { FileGitDiff } from '../../../model/file-git-diff';
import { DiffRenderWindow } from './diff-render-window';
export const VirtualizedDiffBody = (_props: { file: FileGitDiff }) => {
  const rows = derived(() => _props.file.rows.baseVirtualRows);
  const fontSize = derived(() => codeFontSizeKey.value);
  const lineHeight = derived(() => fontSize.value * 1.6);
  const wrap = derived(() => wrapSourceCodeKey.value);
  const formIndex = derived(() => _props.file.rows.commentForm?.index);
  const aiAnchor = derived(() => _props.file.ai?.lineAnchor?.endKey);
  const virtualizer = createWindowVirtualizer<HTMLDivElement>({
    get count() {
      return rows.value.length;
    },
    // Coalesce scroll updates with the file tree and other visible diffs.

    get observeElementOffset() {
      return _props.file.navigation.rowScroll.observeOffset;
    },
    // Keep the estimated body height on mount, but don't mount rows for the
    // wrong range before the body has a document position.
    getScrollElement: () =>
      _props.file.navigation.scrollMargin === undefined ? null : window,
    estimateSize: (index) => {
      const row = rows.value[index];
      if (!row || row.type === 'line' || row.type === 'hunk')
        return lineHeight.value;
      return row.estimatedHeight;
    },
    get getItemKey() {
      return _props.file.rows.getItemKey;
    },
    overscan: 24,
    get rangeExtractor() {
      return _props.file.rows.extractVirtualRange;
    },
    get scrollMargin() {
      return _props.file.navigation.scrollMargin ?? 0;
    },
    measureElement: (element, entry, instance) =>
      entry?.borderBoxSize[0]?.blockSize ??
      measureElement(element, entry, instance),
  });
  const items = derived(() => virtualizer.getVirtualItems().slice());
  return (
    <div
      ref={(element) =>
        bindElement(element, () =>
          _props.file.navigation.getViewportRef(virtualizer),
        )
      }
      class="diff-viewport git-diff-rows w-full"
    >
      <div
        ref={(element) =>
          bindElement(element, () =>
            _props.file.navigation.rowScroll.getWindowRef(
              items.value,
              _props.file.navigation.scrollMargin ?? 0,
            ),
          )
        }
        class="git-diff-virtual-rows"
        style={{
          height: `${virtualizer.getTotalSize()}px`,
        }}
      >
        <DiffRenderWindow
          file={_props.file}
          rows={rows.value}
          items={items.value}
          virtualizer={virtualizer}
          scrollMargin={_props.file.navigation.scrollMargin ?? 0}
          formIndex={formIndex.value}
          aiAnchor={aiAnchor.value}
          wrap={wrap.value}
        />
      </div>
    </div>
  );
};
