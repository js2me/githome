import type { DiffDisplayLine } from '@/shared/lib/diff/parse-unified-diff';

interface SplitDiffCell {
  line: DiffDisplayLine;
  noNewline?: string;
}

export type SplitDiffRow = [before?: SplitDiffCell, after?: SplitDiffCell];

export const getSplitDiffRowKey = ([before, after]: SplitDiffRow) =>
  `${before?.line.oldLine}:${after?.line.newLine}`;

export const alignSplitDiffLines = (lines: DiffDisplayLine[]) => {
  const rows: SplitDiffRow[] = [];
  let before: SplitDiffCell[] = [];
  let after: SplitDiffCell[] = [];
  let previous: SplitDiffCell | undefined;

  const flushChanges = () => {
    for (let i = 0; i < Math.max(before.length, after.length); i += 1) {
      rows.push([before[i], after[i]]);
    }
    before = [];
    after = [];
  };

  for (const line of lines) {
    if (line.type === 'no-newline') {
      if (previous) previous.noNewline = line.text;
      continue;
    }

    const cell = { line };
    previous = cell;
    if (line.type === 'context') {
      flushChanges();
      rows.push([cell, cell]);
    } else if (line.type === 'delete') {
      before.push(cell);
    } else {
      after.push(cell);
    }
  }
  flushChanges();
  return rows;
};
