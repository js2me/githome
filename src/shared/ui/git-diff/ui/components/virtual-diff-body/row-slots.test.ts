import { expect, it } from 'vitest';
import type { VirtualDiffRow } from '@/shared/lib/diff/build-diff-virtual-rows';
import { createRowSlots } from './row-slots';

function line(
  index: number,
  type: 'add' | 'delete' | 'context' = 'add',
): Extract<VirtualDiffRow, { type: 'line' }> {
  return {
    type: 'line',
    id: String(index),
    lineKey: type + index,
    line: {
      type,
      text: String(index),
      oldLine: type === 'add' ? null : index,
      newLine: type === 'delete' ? null : index,
    },
    pairedLine: null,
    prefix: type === 'add' ? '+' : type === 'delete' ? '-' : ' ',
    threadsCount: 0,
    threads: [],
    estimatedHeight: 20,
  };
}
const windowOf = (...indexes: number[]) => indexes.map((index) => ({ index }));

it('reuses only departing slots and keeps the pinned and overlapping rows', () => {
  const rows = [line(1), line(2), line(3), line(4), line(5)];
  const match = createRowSlots();
  const first = match(rows, windowOf(0, 1, 2));
  for (const slot of first) slot.canMove = () => true;
  const next = match(rows, windowOf(0, 2, 3));
  expect(next[0]).toBe(first[0]);
  expect(next[1]).toBe(first[2]);
  expect(next[2]).toBe(first[1]);
  expect(next[2].row()).toBe(rows[3]);
  expect(next[2].index()).toBe(3);
  const back = match(rows, windowOf(0, 1, 2));
  expect(back[1]).toBe(next[2]);
  expect(back[1].row()).toBe(rows[1]);
});

it('does not recycle focused rows, threads or lines without a key', () => {
  const rows = [
    line(1),
    { ...line(2), threadsCount: 1 },
    { ...line(3), lineKey: null },
    line(4),
    line(5),
    line(6),
  ];
  const match = createRowSlots();
  const first = match(rows, windowOf(0, 1, 2));
  first[0].canMove = () => false;
  first[1].canMove = first[2].canMove = () => true;
  const next = match(rows, windowOf(3, 4, 5));
  for (const slot of next) expect(first).not.toContain(slot);
});

it('drops excess slots after shrinking the window and resets on patch replacement', () => {
  const rows = [line(1), line(2), line(3)];
  const match = createRowSlots();
  const first = match(rows, windowOf(0, 1, 2));
  for (const slot of first) slot.canMove = () => true;
  const next = match(rows, windowOf(1));
  expect(next).toHaveLength(1);
  expect(match(rows, windowOf(0, 1))[0]).not.toBe(first[0]);
  const updated = match([line(10)], windowOf(0, 1, 2));
  expect(updated).toHaveLength(1);
  expect(updated[0].row().id).toBe('10');
});

it('reuses a plain line across deletions, additions and context in either direction', () => {
  const rows = [line(1, 'delete'), line(2), line(3, 'context')];
  const match = createRowSlots();
  const [slot] = match(rows, windowOf(0));
  slot.canMove = () => true;
  for (const index of [1, 2, 1, 0]) {
    expect(match(rows, windowOf(index))[0]).toBe(slot);
    expect(slot.row()).toBe(rows[index]);
  }
});
