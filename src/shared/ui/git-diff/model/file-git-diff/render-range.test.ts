import { expect, it } from 'vitest';
import { createDiffRenderRange } from './render-range';

const range = (startIndex: number, endIndex: number, count = 1000) => ({
  startIndex,
  endIndex,
  count,
  overscan: 24,
});

it('retains the same entries until the next viewport needs more overscan', () => {
  const extract = createDiffRenderRange(new Set());
  const initial = extract(range(100, 169));
  expect(extract(range(104, 173))).toBe(initial);
  expect(extract(range(116, 185))).toBe(initial);
  const next = extract(range(117, 186));
  expect(next).not.toBe(initial);
  expect(next[0]).toBe(93);
  expect(next.at(-1)).toBe(210);
});

it('retains the buffer when reversing before its edge', () => {
  const extract = createDiffRenderRange(new Set());
  const initial = extract(range(100, 169));
  expect(extract(range(112, 181))).toBe(initial);
  expect(extract(range(84, 153))).toBe(initial);
  expect(extract(range(83, 152))[0]).toBe(59);
});

it('jumps directly to the new viewport but retains pinned editors', () => {
  const extract = createDiffRenderRange(new Set([108, 512, 1024]));
  extract(range(100, 169));
  const next = extract(range(500, 569));
  expect(next[0]).toBe(108);
  expect(next[1]).toBe(476);
  expect(next.at(-1)).toBe(593);
  expect(next.filter((index) => index === 512)).toHaveLength(1);
  expect(next).not.toContain(1024);
});

it('clips the window at both ends and rebuilds it after the row count changes', () => {
  const extract = createDiffRenderRange(new Set([990]));
  const top = extract(range(0, 69));
  expect(top[0]).toBe(0);
  expect(extract(range(4, 73))).toBe(top);
  const bottom = extract(range(987, 999));
  expect(bottom.at(-1)).toBe(999);
  const smaller = extract(range(920, 969, 970));
  expect(smaller.at(-1)).toBe(969);
  expect(smaller).not.toContain(990);
});

it('keeps a spare row when fractional positioning changes the visible count by one', () => {
  const extract = createDiffRenderRange(new Set());
  const initial = extract(range(100, 145));
  expect(extract(range(124, 168))).toHaveLength(initial.length);
  expect(extract(range(148, 193))).toHaveLength(initial.length);
  expect(extract(range(220, 253))).toHaveLength(34 + 48);
  expect(extract(range(972, 999)).at(-1)).toBe(999);
});
