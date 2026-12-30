import type { VirtualDiffRow } from '@/shared/lib/diff/build-diff-virtual-rows';
import type { DiffLineSelection } from '@/shared/lib/diff/diff-line-selection';
import type { MarkdownSelection } from '@/shared/lib/markdown/insert-markdown-at-selection';

// GitLab anchors our range comments on the last line and accepts offsets of up to 100.
const maxLinesAbove = 100;

export function getSuggestionLines(
  rows: readonly VirtualDiffRow[],
  { startKey, endKey }: DiffLineSelection,
): string[] | undefined {
  const lines: string[] = [];
  let lastKey: string | undefined;
  let previousLine = 0;
  for (const row of rows) {
    if (!lines.length) {
      if (row.type !== 'line') continue;
      if (row.lineKey === startKey) lastKey = endKey;
      else if (row.lineKey === endKey) lastKey = startKey;
      else continue;
    }
    if (row.type === 'thread') continue;
    if (row.type !== 'line' || !row.lineKey || lines.length > maxLinesAbove)
      return;
    const { type, newLine, text } = row.line;
    if (
      (type !== 'add' && type !== 'context') ||
      !newLine ||
      newLine < 1 ||
      (previousLine && newLine !== previousLine + 1)
    )
      return;
    previousLine = newLine;
    lines.push(text.replace(/\r$/, ''));
    if (row.lineKey === lastKey) return lines;
  }
}

export function appendSuggestion(
  body: string,
  lines: readonly string[],
): MarkdownSelection {
  const code = lines.join('\n');
  let width = 3;
  for (const [run] of code.matchAll(/`{3,}/g))
    width = Math.max(width, run.length + 1);
  const fence = '`'.repeat(width);
  const gap =
    !body || body.endsWith('\n\n') ? '' : body.endsWith('\n') ? '\n' : '\n\n';
  const prefix = `${body}${gap}${fence}suggestion:-${lines.length - 1}+0\n`;
  return {
    value: `${prefix}${code}\n${fence}`,
    selectionStart: prefix.length,
    selectionEnd: prefix.length + code.length,
  };
}
