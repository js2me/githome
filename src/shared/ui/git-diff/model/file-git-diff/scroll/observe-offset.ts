import {
  observeWindowOffset,
  type VirtualItem,
  type Virtualizer,
} from '@tanstack/solid-virtual';

interface RenderedBand {
  top: number;
  bottom: number;
}

export const getRenderedBands = (
  items: readonly Pick<VirtualItem, 'index' | 'start' | 'end'>[],
  margin: number,
) => {
  const bands: RenderedBand[] = [];
  let previous = -2;
  for (const item of items) {
    const bottom = item.end - margin;
    // A pinned editor can be mounted far outside the code window.
    if (item.index === previous + 1) bands.at(-1)!.bottom = bottom;
    else bands.push({ top: item.start - margin, bottom });
    previous = item.index;
  }
  return bands;
};

export const needsImmediateDiffRows = ({
  offset,
  previous,
  viewportHeight,
  bodyTop,
  bodyHeight,
  bands,
}: {
  offset: number;
  previous: number;
  viewportHeight: number;
  bodyTop: number;
  bodyHeight: number;
  bands: readonly RenderedBand[];
}) => {
  if (offset === previous || viewportHeight <= 0) return false;
  const center = offset + viewportHeight / 2 - bodyTop;
  if (center < 0 || center >= bodyHeight) return false;

  // Leave normal buffered movement asynchronous. When we run out of mounted
  // lines, prioritize the body at the viewport center in the scroll direction.
  const lead = viewportHeight * 0.3 * Math.sign(offset - previous);
  const edge = Math.max(0, Math.min(center + lead, bodyHeight - 1));
  const start = Math.min(center, edge);
  const end = Math.max(center, edge);
  return !bands.some(({ top, bottom }) => top <= start && bottom > end);
};

export class DiffRowScroll {
  private bands: RenderedBand[] = [];
  private windowRef?: {
    items: readonly VirtualItem[];
    margin: number;
    attach: (element: HTMLDivElement | null) => void;
  };

  getWindowRef(items: readonly VirtualItem[], margin: number) {
    if (this.windowRef?.items === items && this.windowRef.margin === margin)
      return this.windowRef.attach;

    const attach = (element: HTMLDivElement | null) => {
      // The ref runs after the rows mount. No DOM measurement is needed.
      this.bands = element ? getRenderedBands(items, margin) : [];
    };
    this.windowRef = { items, margin, attach };
    return attach;
  }

  observeOffset = (
    instance: Virtualizer<Window, HTMLDivElement>,
    update: (offset: number, scrolling: boolean) => void,
  ) => {
    let frame = 0;
    const stop = observeWindowOffset(instance, (offset, scrolling) => {
      cancelAnimationFrame(frame);
      const previous = instance.scrollOffset ?? offset;
      const viewportHeight = instance.scrollRect?.height ?? 0;
      const bodyTop = instance.options.scrollMargin;
      if (
        !scrolling ||
        (offset !== previous &&
          offset + viewportHeight / 2 >= bodyTop &&
          needsImmediateDiffRows({
            offset,
            previous,
            viewportHeight,
            bodyTop,
            bodyHeight: instance.getTotalSize(),
            bands: this.bands,
          }))
      ) {
        update(offset, scrolling);
      } else {
        frame = requestAnimationFrame(() => update(offset, scrolling));
      }
    });
    return () => {
      cancelAnimationFrame(frame);
      stop?.();
    };
  };
}
