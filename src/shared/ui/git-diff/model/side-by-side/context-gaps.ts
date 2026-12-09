import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import type { DiffExpandGap } from '@/shared/lib/diff/expand-diff-context';
import type { DiffHunk } from '@/shared/lib/diff/parse-unified-diff';
import type { SplitDiffRow } from './align-lines';

export interface DiffFileSource {
  change: ReviewFileChange;
  baseRef?: string | null;
  headRef?: string | null;
}

export interface SplitContextGap extends DiffExpandGap {
  oldStart: number;
  newStart: number;
}

export interface SplitContextContents {
  oldLines: string[];
  newLines: string[];
}

const hunkRange = (header: string) => {
  const match = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(header);
  if (!match) return undefined;
  const oldCount = Number(match[2] ?? 1);
  const newCount = Number(match[4] ?? 1);
  // A zero-length range names the line just before the insert/delete position.
  const oldStart = Number(match[1]) + Number(oldCount === 0);
  const newStart = Number(match[3]) + Number(newCount === 0);
  return {
    oldStart,
    newStart,
    oldEnd: oldStart + oldCount,
    newEnd: newStart + newCount,
  };
};

export const getSplitContextGaps = (
  hunks: DiffHunk[],
  oldLength: number | undefined,
  newLength: number | undefined,
) => {
  const gaps = new Map<string, SplitContextGap>();
  if (!hunks.length) return gaps;
  let oldStart = 1;
  let newStart = 1;

  const add = (
    id: string,
    direction: DiffExpandGap['direction'],
    oldEnd: number | undefined,
    newEnd: number | undefined,
  ) => {
    const oldCount =
      oldEnd === undefined ? null : Math.max(0, oldEnd - oldStart);
    const newCount =
      newEnd === undefined ? null : Math.max(0, newEnd - newStart);
    // Different lengths imply a missing change, not unchanged context.
    if (oldCount !== null && newCount !== null && oldCount !== newCount) return;
    const hiddenCount =
      oldCount === null || newCount === null ? null : oldCount;
    if (hiddenCount === 0) return;
    gaps.set(id, {
      id,
      direction,
      oldStart,
      newStart,
      hiddenCount,
      newLineStart: newStart,
      newLineEnd: newEnd === undefined ? null : newEnd - 1,
    });
  };

  for (const [index, hunk] of hunks.entries()) {
    const range = hunkRange(hunk.header);
    if (!range) return new Map<string, SplitContextGap>();
    add(
      index ? `between:${index - 1}` : 'top',
      index ? 'down' : 'up',
      range.oldStart,
      range.newStart,
    );
    oldStart = range.oldEnd;
    newStart = range.newEnd;
  }
  add(
    'bottom',
    'down',
    oldLength === undefined ? undefined : oldLength + 1,
    newLength === undefined ? undefined : newLength + 1,
  );
  return gaps;
};

export const getSplitContextRows = (
  gap: SplitContextGap,
  { oldLines, newLines }: SplitContextContents,
  start: number,
  end: number,
): SplitDiffRow[] => {
  const rows: SplitDiffRow[] = [];
  for (let slot = start; slot < end; slot += 1) {
    const oldLine = gap.oldStart + slot;
    const newLine = gap.newStart + slot;
    const before = oldLines[oldLine - 1];
    const after = newLines[newLine - 1];
    if (before === undefined || after === undefined) continue;
    rows.push([
      { line: { type: 'context', oldLine, newLine, text: before } },
      { line: { type: 'context', oldLine, newLine, text: after } },
    ]);
  }
  return rows;
};
