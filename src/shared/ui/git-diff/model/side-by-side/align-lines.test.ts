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

it('aligns matching statements after new lines and leaves unrelated changes unpaired', () => {
  const rows = alignPatch(`@@ -3,3 +5,5 @@
-const modal = new ModalBase(this, params);
-this.attach(modal.id, modal as Modal);
-removeFromStack(previousWindow);
+// Обычное окно принадлежит области.
+const signal = this.getScopeSignal();
+const modal = new ModalBase(this, params, () => signal);
+this.attach(modal.id, modal, signal);
+notifySubscribers(currentScope);`);

  expect(
    rows.map(([before, after]) => [before?.line.oldLine, after?.line.newLine]),
  ).toEqual([
    [undefined, 5],
    [undefined, 6],
    [3, 7],
    [4, 8],
    [5, 9],
  ]);
  const [before, after] = rows[2];
  expect(before?.pairedLine).toBe(after?.line);
  expect(after?.pairedLine).toBe(before?.line);
  expect(rows[4].map((cell) => cell?.pairedLine)).toEqual([
    undefined,
    undefined,
  ]);
});
