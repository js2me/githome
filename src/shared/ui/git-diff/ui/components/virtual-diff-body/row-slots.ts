import { type Accessor, createSignal } from 'solid-js';
import type { VirtualDiffRow } from '@/shared/lib/diff/build-diff-virtual-rows';

interface RowSlot {
  index: Accessor<number>;
  row: Accessor<VirtualDiffRow>;
  move: (index: number) => void;
  canMove?: () => boolean;
}

function createSlot(rows: VirtualDiffRow[], initial: number): RowSlot {
  const [index, move] = createSignal(initial);
  return { index, move, row: () => rows[index()] };
}

function isPlainLine(row: VirtualDiffRow) {
  return row.type === 'line' && !!row.lineKey && !row.threadsCount;
}

// Reuse only slots leaving the same patch in this update. A kept index
// (including a pinned editor) always keeps its own slot. mapArray disposes
// any leftovers, so there is no cache of hidden DOM or subscriptions.
export function createRowSlots() {
  const mounted = new Map<number, RowSlot>();
  let patch: VirtualDiffRow[] | undefined;
  return (rows: VirtualDiffRow[], items: readonly { index: number }[]) => {
    if (patch !== rows) {
      mounted.clear();
      patch = rows;
    }
    const next = new Set(items.map((item) => item.index));
    const free: RowSlot[] = [];
    for (const [index, slot] of mounted) {
      if (next.has(index)) continue;
      mounted.delete(index);
      if (isPlainLine(rows[index]) && slot.canMove?.()) free.push(slot);
    }

    const result: RowSlot[] = [];
    for (const { index } of items) {
      const row = rows[index];
      // A range can briefly outlive a patch that was replaced by a shorter one.
      if (!row) break;
      let slot = mounted.get(index);
      if (!slot) {
        if (isPlainLine(row)) slot = free.shift();
        if (slot) slot.move(index);
        else slot = createSlot(rows, index);
        mounted.set(index, slot);
      }
      result.push(slot);
    }
    return result;
  };
}
