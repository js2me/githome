import type { VirtualItem, Virtualizer } from '@tanstack/solid-virtual';
import {
  createEffect,
  createMemo,
  createRenderEffect,
  mapArray,
  onCleanup,
  untrack,
} from 'solid-js';
import type { VirtualDiffRow } from '@/shared/lib/diff/build-diff-virtual-rows';
import { bindElement } from '@/shared/lib/solid/dom';
import type { FileGitDiff } from '../../../model/file-git-diff';
import { DiffRowFrame } from './diff-row-frame';
import { createRowSlots } from './row-slots';

interface Props {
  file: FileGitDiff;
  rows: VirtualDiffRow[];
  items: VirtualItem[];
  virtualizer: Virtualizer<Window, HTMLDivElement>;
  height: number;
  scrollMargin: number;
  formIndex?: number;
  aiAnchor?: string;
  wrap: boolean;
}

export function DiffRenderWindow(props: Props) {
  const { file, virtualizer } = props;
  const slots = createRowSlots();
  const visible = createMemo(
    mapArray(
      () => slots(props.rows, props.items),
      (slot) => {
        const element = (
          <div>
            <DiffRowFrame row={slot.row()} index={slot.index()} file={file} />
          </div>
        ) as HTMLDivElement;
        const state = {
          element,
          index: -1,
          top: Number.NaN,
          join: false,
          dynamic: false,
        };
        slot.canMove = () =>
          !state.dynamic && !element.contains(document.activeElement);
        onCleanup(() => {
          element.remove();
          if (state.dynamic) virtualizer.measureElement(null);
        });
        return state;
      },
    ),
  );
  let container!: HTMLDivElement;
  const viewport = (
    <div
      ref={(element) => {
        container = element;
        bindElement(element, () =>
          file.navigation.rowScroll.getWindowRef(
            props.items,
            props.scrollMargin,
          ),
        );
      }}
      class="git-diff-virtual-rows"
      style={{ height: `${props.height}px` }}
    />
  );

  // Only the nodes receiving a new line should move. Keeping the other
  // nodes connected preserves keyboard focus, text selection and editors.
  createRenderEffect(() => {
    const frame = visible();
    const { items } = props;
    let before: HTMLDivElement | null = null;
    for (let i = frame.length - 1; i >= 0; i--) {
      const state = frame[i];
      const { element } = state;
      const { index } = items[i];
      if (state.index !== index) {
        state.index = index;
        element.dataset.index = String(index);
        if (element.parentNode !== container || element.nextSibling !== before)
          container.insertBefore(element, before);
      }
      before = element;
    }
  });

  // Apply geometry in one pass and measure after all writes have completed.
  createEffect(() => {
    const { rows, items, scrollMargin, wrap, formIndex, aiAnchor } = props;
    const measure: HTMLDivElement[] = [];
    const windowRows = visible();
    for (const [position, item] of items.entries()) {
      const { index, key, start } = item;
      const row = rows[index];
      const state = windowRows[position];
      if (!state) break;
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

  return viewport;
}
