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
  createRenderEffect,
  createSignal,
  onCleanup,
  onMount,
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
  const attachViewport = (element: HTMLDivElement) => {
    bindElement(element, () => navigation.getViewportRef(virtualizer));
    onMount(() => {
      const scroll = element.closest<HTMLElement>('.git-diff-body-scroll');
      if (!scroll || !CSS.supports('contain-intrinsic-block-size', '1px'))
        return;
      // The virtualizer already knows the height. Contain layout at the
      // scroller so wide rows still contribute to its horizontal overflow.
      scroll.style.contain = 'size layout';
      createRenderEffect(() => {
        scroll.style.containIntrinsicBlockSize = `${height()}px`;
      });
      // Chromium rounds the origin of a layout containment boundary.
      // Align it to a pixel while keeping the rows at their measured position.
      createRenderEffect(() => {
        const top = navigation.scrollMargin ?? 0;
        const fraction = top - Math.floor(top);
        scroll.style.marginBlockStart = `${-fraction}px`;
        scroll.style.paddingBlockStart = `${fraction}px`;
      });
      onCleanup(() => {
        scroll.style.marginBlockStart = '';
        scroll.style.paddingBlockStart = '';
        scroll.style.contain = '';
        scroll.style.containIntrinsicBlockSize = '';
      });
    });
  };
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
    <div ref={attachViewport} class="diff-viewport git-diff-rows w-full">
      <DiffRenderWindow
        file={file}
        rows={rows.baseVirtualRows}
        items={items()}
        virtualizer={virtualizer}
        height={height()}
        scrollMargin={navigation.scrollMargin ?? 0}
        formIndex={rows.commentForm?.index}
        aiAnchor={file.ai?.lineAnchor?.endKey}
        wrap={wrapSourceCodeKey.value}
      />
    </div>
  );
}
