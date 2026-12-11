import type { VirtualDiffRow } from '@/shared/lib/diff/build-diff-virtual-rows';
import type { DiffDisplayLine } from '@/shared/lib/diff/parse-unified-diff';

type LineRow = Extract<VirtualDiffRow, { type: 'line' }>;
type ThreadRow = Extract<VirtualDiffRow, { type: 'thread' }>;

export type SplitReviewLine = {
  index: number;
  row: LineRow;
  threads: Array<{ index: number; row: ThreadRow }>;
};

export const getSplitReviewLineKey = ({
  type,
  oldLine,
  newLine,
}: DiffDisplayLine) => `${type}:${oldLine ?? ''}:${newLine ?? ''}`;

export const indexSplitReviewRows = (rows: readonly VirtualDiffRow[]) => {
  const lines = new Map<string, SplitReviewLine>();
  const orphanThreads: SplitReviewLine['threads'] = [];
  let line: SplitReviewLine | undefined;

  for (const [index, row] of rows.entries()) {
    if (row.type === 'line') {
      line = { index, row, threads: [] };
      lines.set(getSplitReviewLineKey(row.line), line);
    } else if (row.type === 'thread') {
      if (line && row.lineKey && line.row.lineKey === row.lineKey) {
        line.threads.push({ index, row });
      } else {
        orphanThreads.push({ index, row });
      }
    } else {
      line = undefined;
    }
  }

  return { lines, orphanThreads };
};
