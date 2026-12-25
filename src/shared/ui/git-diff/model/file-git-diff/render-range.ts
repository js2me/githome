import type { Range } from '@tanstack/solid-virtual';

// Retain the same mounted rows while the viewport still has a safe buffer.
export const createDiffRenderRange = (pinned: ReadonlySet<number>) => {
  let start = -1;
  let end = -1;
  let previousCount = -1;
  let previousOverscan = -1;
  let indexes: number[] = [];

  return ({ startIndex, endIndex, overscan, count }: Range) => {
    const reserve = Math.ceil(overscan / 3);
    const safeStart = Math.max(0, startIndex - reserve);
    const safeEnd = Math.min(count - 1, endIndex + reserve);
    const sameList = count === previousCount && overscan === previousOverscan;
    if (sameList && safeStart >= start && safeEnd <= end) {
      return indexes;
    }

    // Fractional line heights can alternate between N and N + 1 visible
    // rows. Retain the extra row instead of remounting it on every change.
    const previousSpan = end - start;
    start = Math.max(0, startIndex - overscan);
    end = Math.min(count - 1, endIndex + overscan);
    if (
      sameList &&
      end - start === previousSpan - 1 &&
      start > 0 &&
      end < count - 1
    )
      end++;
    previousCount = count;
    previousOverscan = overscan;
    indexes = [];
    for (let index = start; index <= end; index++) indexes.push(index);
    for (const index of pinned) {
      if (index >= 0 && index < count && (index < start || index > end))
        indexes.push(index);
    }
    if (pinned.size) indexes.sort((a, b) => a - b);
    return indexes;
  };
};
