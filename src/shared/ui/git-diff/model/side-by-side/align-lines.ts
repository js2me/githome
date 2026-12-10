import { defaultDiffEngine } from '@/shared/lib/diff/engines/options';
import type { DiffDisplayLine } from '@/shared/lib/diff/parse-unified-diff';
import { buildWordDiffPairMap } from '@/shared/lib/diff/word-diff/pair-changed-lines';

interface SplitDiffCell {
  line: DiffDisplayLine;
  pairedLine?: DiffDisplayLine;
  noNewline?: string;
}

export type SplitDiffRow = [before?: SplitDiffCell, after?: SplitDiffCell];

export const getSplitDiffRowKey = ([before, after]: SplitDiffRow) =>
  `${before?.line.oldLine}:${after?.line.newLine}`;

export const alignSplitDiffLines = (
  lines: DiffDisplayLine[],
  engine = defaultDiffEngine,
  path?: string,
) => {
  const rows: SplitDiffRow[] = [];
  const pairs = buildWordDiffPairMap(lines, engine, path);
  let before: SplitDiffCell[] = [];
  let after: SplitDiffCell[] = [];
  let previous: SplitDiffCell | undefined;

  const flushChanges = () => {
    let oldIndex = 0;
    let newIndex = 0;
    const flushTo = (oldEnd: number, newEnd: number) => {
      while (oldIndex < oldEnd || newIndex < newEnd) {
        rows.push([
          oldIndex < oldEnd ? before[oldIndex++] : undefined,
          newIndex < newEnd ? after[newIndex++] : undefined,
        ]);
      }
    };

    if (pairs.size && before.length && after.length) {
      const afterPositions = new Map(
        after.map(({ line }, index) => [line, index]),
      );
      for (const [oldPosition, { pairedLine }] of before.entries()) {
        const newPosition = pairedLine && afterPositions.get(pairedLine);
        if (newPosition === undefined) continue;
        flushTo(oldPosition, newPosition);
        rows.push([before[oldIndex++], after[newIndex++]]);
      }
    }
    flushTo(before.length, after.length);
    before = [];
    after = [];
  };

  for (const line of lines) {
    if (line.type === 'no-newline') {
      if (previous) previous.noNewline = line.text;
      continue;
    }

    const cell = { line, pairedLine: pairs.get(line) };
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
