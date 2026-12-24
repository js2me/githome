import {
  measureElement,
  observeWindowRect,
  type VirtualItem,
  Virtualizer,
  type VirtualizerOptions,
  windowScroll,
} from '@tanstack/solid-virtual';
import {
  batch,
  createComputed,
  createSignal,
  onCleanup,
  untrack,
} from 'solid-js';
import {
  codeFontSizeKey,
  wrapSourceCodeKey,
} from '@/shared/lib/code-view-preferences';
import { bindElement } from '@/shared/lib/solid/dom';
import type { FileGitDiff } from '../../../model/file-git-diff';
import { DiffRenderWindow } from './diff-render-window';

// Publish one window per scroll. Reconciling every property of every item
// through a Solid store costs more than updating the few changed positions.
export function VirtualizedDiffBody({ file }: { file: FileGitDiff }) {
  const { navigation, rows } = file;
  const [items, setItems] = createSignal<VirtualItem[]>([]);
  const [height, setHeight] = createSignal(0);
  const sync = (instance: Virtualizer<Window, HTMLDivElement>) => {
    instance._willUpdate();
    batch(() => {
      setItems(instance.getVirtualItems());
      setHeight(instance.getTotalSize());
    });
  };
  const options = (): VirtualizerOptions<Window, HTMLDivElement> => {
    const margin = navigation.scrollMargin;
    const data = rows.baseVirtualRows;
    const lineHeight = codeFontSizeKey.value * 1.6;
    return {
      count: data.length,
      getItemKey: rows.getItemKey,
      rangeExtractor: rows.extractVirtualRange,
      scrollMargin: margin ?? 0,
      overscan: 24,
      initialOffset: () => window.scrollY,
      scrollToFn: windowScroll,
      observeElementRect: observeWindowRect,
      observeElementOffset: navigation.rowScroll.observeOffset,
      // Wait for the body's document position before mounting virtual rows.
      getScrollElement: () => (margin === undefined ? null : window),
      estimateSize: (index) => {
        const row = data[index];
        return !row || row.type === 'line' || row.type === 'hunk'
          ? lineHeight
          : row.estimatedHeight;
      },
      measureElement: (element, entry, instance) =>
        entry?.borderBoxSize[0]?.blockSize ??
        measureElement(element, entry, instance),
      onChange: sync,
    };
  };
  const virtualizer = new Virtualizer(options());
  onCleanup(virtualizer._didMount());
  createComputed(() => {
    const next = options();
    untrack(() => {
      virtualizer.setOptions(next);
      sync(virtualizer);
    });
  });

  return (
    <div
      ref={(element) =>
        bindElement(element, () => navigation.getViewportRef(virtualizer))
      }
      class="diff-viewport git-diff-rows w-full"
    >
      <div
        ref={(element) =>
          bindElement(element, () =>
            navigation.rowScroll.getWindowRef(
              items(),
              navigation.scrollMargin ?? 0,
            ),
          )
        }
        class="git-diff-virtual-rows"
        style={{ height: `${height()}px` }}
      >
        <DiffRenderWindow
          file={file}
          rows={rows.baseVirtualRows}
          items={items()}
          virtualizer={virtualizer}
          scrollMargin={navigation.scrollMargin ?? 0}
          formIndex={rows.commentForm?.index}
          aiAnchor={file.ai?.lineAnchor?.endKey}
          wrap={wrapSourceCodeKey.value}
        />
      </div>
    </div>
  );
}
