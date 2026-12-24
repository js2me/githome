import type { VirtualItem, Virtualizer } from '@tanstack/solid-virtual';
import { For, Show } from 'solid-js';
import type { VirtualDiffRow } from '@/shared/lib/diff/build-diff-virtual-rows';
import { bindElement, styleSize } from '@/shared/lib/solid/dom';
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
  return (
    <For each={props.items}>
      {(item, position) => (
        <Show when={props.rows[item.index]} keyed>
          {(row) => {
            const joinNext = () => {
              const next = props.rows[item.index + 1];
              return (
                props.items[position() + 1]?.index === item.index + 1 &&
                row.type === 'line' &&
                next?.type === 'line' &&
                row.line.type === next.line.type &&
                !row.threadsCount &&
                !next.threadsCount &&
                item.index !== props.formIndex &&
                (props.aiAnchor === undefined || row.lineKey !== props.aiAnchor)
              );
            };
            const measure = () =>
              props.wrap ||
              row.type !== 'line' ||
              row.threadsCount > 0 ||
              item.index === props.formIndex ||
              (props.aiAnchor !== undefined &&
                row.lineKey === props.aiAnchor) ||
              props.virtualizer.itemSizeCache.has(item.key);
            return (
              <div
                data-index={item.index}
                data-diff-join-next-line={joinNext() ? '' : undefined}
                data-diff-measure-row={measure() ? '' : undefined}
                ref={(element) =>
                  bindElement(element, () =>
                    measure() ? props.virtualizer.measureElement : undefined,
                  )
                }
                style={{ top: styleSize(item.start - props.scrollMargin) }}
              >
                <DiffRowFrame row={row} index={item.index} file={props.file} />
              </div>
            );
          }}
        </Show>
      )}
    </For>
  );
}
