import type { VirtualItem, Virtualizer } from '@tanstack/solid-virtual';
import { createEffect, For, onCleanup, untrack } from 'solid-js';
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

export function DiffRenderWindow(props: Props) {
  const { file, virtualizer } = props;
  const elements = new WeakMap<
    VirtualDiffRow,
    {
      element: HTMLDivElement;
      top?: number;
      join: boolean;
      dynamic: boolean;
    }
  >();
  const visible = () => {
    const { rows, items } = props;
    const result: VirtualDiffRow[] = [];
    for (const item of items) {
      const row = rows[item.index];
      // Ranges (including pinned rows) are sorted. An old range can still
      // point past the end when a shorter patch replaces the current one.
      if (!row) break;
      result.push(row);
    }
    return result;
  };

  // Keep nodes keyed by the immutable row when the window moves. Apply
  // geometry in one pass and measure only after all writes have completed.
  createEffect(() => {
    const { rows, items, scrollMargin, wrap, formIndex, aiAnchor } = props;
    const measure: HTMLDivElement[] = [];
    for (const [position, item] of items.entries()) {
      const { index, key, start } = item;
      const row = rows[index];
      const state = elements.get(row);
      if (!state) continue;
      const { element } = state;
      const next = rows[index + 1];
      const extra =
        index === formIndex ||
        (aiAnchor !== undefined &&
          row.type === 'line' &&
          row.lineKey === aiAnchor);
      const join =
        !extra &&
        row.type === 'line' &&
        next?.type === 'line' &&
        row.line.type === next.line.type &&
        !row.threadsCount &&
        !next.threadsCount &&
        items[position + 1]?.index === index + 1;
      const dynamic =
        wrap ||
        extra ||
        row.type !== 'line' ||
        row.threadsCount > 0 ||
        virtualizer.itemSizeCache.has(key);
      const top = start - scrollMargin;
      if (state.top !== top) {
        state.top = top;
        element.style.top = `${top}px`;
      }
      if (state.join !== join) {
        state.join = join;
        element.toggleAttribute('data-diff-join-next-line', join);
      }
      if (state.dynamic !== dynamic) {
        state.dynamic = dynamic;
        element.toggleAttribute('data-diff-measure-row', dynamic);
        if (dynamic) measure.push(element);
      }
    }
    if (measure.length)
      untrack(() => {
        for (const element of measure) virtualizer.measureElement(element);
      });
  });

  return (
    <For each={visible()}>
      {(row, position) => {
        const index = props.items[position()].index;
        return (
          <div
            data-index={index}
            ref={(element) => {
              const state = { element, join: false, dynamic: false };
              elements.set(row, state);
              onCleanup(() => {
                elements.delete(row);
                if (state.dynamic) virtualizer.measureElement(null);
              });
            }}
          >
            <DiffRowFrame row={row} index={index} file={file} />
          </div>
        );
      }}
    </For>
  );
}
