import { expect, it } from 'vitest';
import { parseUnifiedDiff } from '@/shared/lib/diff/parse-unified-diff';
import { alignSplitDiffLines } from './align-lines';

const alignPatch = (patch: string) =>
  alignSplitDiffLines(parseUnifiedDiff(patch).hunks[0].lines);

it('aligns replacements and shared context without shifting either side', () => {
  const rows = alignPatch(
    '@@ -4,4 +9,4 @@\n-old\n-also removed\n+new\n shared\n+inserted\n tail',
  );

  expect(
    rows.map(([before, after]) => [before?.line.oldLine, after?.line.newLine]),
  ).toEqual([
    [4, 9],
    [5, undefined],
    [6, 10],
    [undefined, 11],
    [7, 12],
  ]);
  expect(rows[0].map((cell) => cell?.line.text)).toEqual(['old', 'new']);
});

it('keeps the missing-newline marker on its own side of a replacement', () => {
  const marker = '\\ No newline at end of file';
  const [[before, after]] = alignPatch(`@@ -1 +1 @@\n-old\n${marker}\n+new`);

  expect(before?.noNewline).toBe(marker);
  expect(after?.noNewline).toBeUndefined();
});
