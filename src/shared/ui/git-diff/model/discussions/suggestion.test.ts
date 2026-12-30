import { expect, it } from 'vitest';
import { buildDiffVirtualRows } from '@/shared/lib/diff/build-diff-virtual-rows';
import { getOrderedCommentableLineKeys } from '@/shared/lib/diff/diff-line-selection';
import { parseUnifiedDiff } from '@/shared/lib/diff/parse-unified-diff';
import { appendSuggestion, getSuggestionLines } from './suggestion';

function patch(...content: string[]) {
  const diff = ['@@ -3 +3 @@', ...content].join('\n');
  const rows = buildDiffVirtualRows({
    change: {
      old_path: 'before.md',
      new_path: 'after.md',
      new_file: false,
      deleted_file: false,
      renamed_file: true,
      diff,
    },
    threadIndex: new Map(),
    parsed: parseUnifiedDiff(diff),
  });
  const keys = getOrderedCommentableLineKeys(rows);
  return (start: number, end = start) =>
    getSuggestionLines(rows, { startKey: keys[start], endKey: keys[end] });
}

it('uses new-side source in file order, retaining blank lines, tabs and trailing spaces', () => {
  const lines = patch(' \tcontext  \r', '+', '+    /approve\r', '+  😀');
  expect(lines(0)).toEqual(['\tcontext  ']);
  expect(lines(1)).toEqual(['']);
  expect(lines(3, 0)).toEqual(['\tcontext  ', '', '    /approve', '  😀']);
  const suggestion = appendSuggestion('Existing note  ', lines(0, 3)!);
  expect(suggestion.value).toBe(
    'Existing note  \n\n```suggestion:-3+0\n\tcontext  \n\n    /approve\n  😀\n```',
  );
  expect(
    suggestion.value.slice(suggestion.selectionStart, suggestion.selectionEnd),
  ).toBe('\tcontext  \n\n    /approve\n  😀');
});

it('omits deleted lines, mixed ranges, missing endpoints and hidden gaps', () => {
  const lines = patch(' first', '-removed', '+added', '@@ -11 +12 @@', '+last');
  expect(lines(1)).toBeUndefined();
  expect(lines(0, 2)).toBeUndefined();
  expect(lines(2, 3)).toBeUndefined();
  expect(lines(3, 8)).toBeUndefined();
  expect(lines(2)).toEqual(['added']);
});

it('accepts exactly 100 lines above the comment anchor and never silently truncates the range', () => {
  const lines = patch(...Array.from({ length: 102 }, (_, n) => `+${n}`));
  expect(appendSuggestion('', lines(0, 100)!).value).toMatch(
    /^```suggestion:-100\+0\n0\n/,
  );
  expect(lines(0, 101)).toBeUndefined();
});

it('chooses a fence longer than any nested code block and selects only the replacement', () => {
  const block = ['```js', 'const ticks = "````";', '```'];
  for (const note of ['Note', 'Note\n', 'Note\n\n']) {
    const { value, selectionStart, selectionEnd } = appendSuggestion(
      note,
      block,
    );
    expect(value).toBe(
      ['Note', '', '`````suggestion:-2+0', ...block, '`````'].join('\n'),
    );
    expect(value.slice(selectionStart, selectionEnd)).toBe(block.join('\n'));
  }
  const empty = appendSuggestion('', ['']);
  expect(empty.value).toBe('```suggestion:-0+0\n\n```');
  expect(empty.selectionStart).toBe(empty.selectionEnd);
});
