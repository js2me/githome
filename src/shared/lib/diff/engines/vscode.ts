import { DefaultLinesDiffComputer } from 'vscode-diff';

const computer = new DefaultLinesDiffComputer();

export const computeVSCodeDiff = (
  before: string[],
  after: string[],
  budget: number,
) =>
  computer.computeDiff(before, after, {
    ignoreTrimWhitespace: false,
    computeMoves: false,
    maxComputationTimeMs: budget,
  });

const charCount = (lines: string[]) =>
  lines.reduce((length, line) => length + line.length + 1, 0);

export const computeVSCodeAnchorScores = (
  before: string[],
  after: string[],
  budget = 8,
) => {
  // This supplies hints for ambiguous row alignment on the UI thread.
  if (
    before.length * after.length === 1 ||
    charCount(before) + charCount(after) > 12_000
  )
    return;

  const diff = computeVSCodeDiff(before, after, budget);
  if (diff.hitTimeout || diff.changes.some((change) => !change.innerChanges))
    return;

  const scores = new Uint8Array(before.length * after.length);
  let oldLine = 0;
  let newLine = 0;
  let oldColumn = 0;
  let newColumn = 0;

  // The gaps between VS Code's changed ranges are equal text. Credit each
  // aligned pair for shared identifiers, not whitespace or lone delimiters.
  const markGap = (endLine: number, endColumn: number) => {
    while (
      oldLine < before.length &&
      newLine < after.length &&
      (oldLine < endLine || (oldLine === endLine && oldColumn < endColumn))
    ) {
      const stop = oldLine < endLine ? before[oldLine].length : endColumn;
      const length = Math.min(
        stop - oldColumn,
        after[newLine].length - newColumn,
      );
      if (length > 0) {
        const shared = before[oldLine].slice(oldColumn, oldColumn + length);
        const index = oldLine * after.length + newLine;
        const letters = shared.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
        scores[index] = Math.min(12, scores[index] + letters);
      }
      if (oldLine === endLine) break;
      oldLine += 1;
      newLine += 1;
      oldColumn = 0;
      newColumn = 0;
    }
  };

  for (const change of diff.changes) {
    for (const inner of change.innerChanges ?? []) {
      const old = inner.originalRange;
      const next = inner.modifiedRange;
      markGap(old.startLineNumber - 1, old.startColumn - 1);
      oldLine = old.endLineNumber - 1;
      newLine = next.endLineNumber - 1;
      oldColumn = old.endColumn - 1;
      newColumn = next.endColumn - 1;
    }
  }
  markGap(before.length, 0);
  return scores;
};
