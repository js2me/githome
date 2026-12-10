import { expect, it } from 'vitest';
import { parseUnifiedDiff } from '../parse-unified-diff';
import { buildWordDiffPairMap } from './pair-changed-lines';

const linesFromPatch = (patch: string) =>
  parseUnifiedDiff(patch).hunks[0].lines;

it('matches across a missing-newline marker', () => {
  const lines = linesFromPatch(`@@ -1 +1 @@
-const before = runTask();
\\ No newline at end of file
+const after = runTask();`);

  const pairs = buildWordDiffPairMap(lines);
  expect(pairs.size).toBe(2);
  expect(pairs.get(lines[0])).toBe(lines[2]);
  expect(pairs.get(lines[2])).toBe(lines[0]);
});

it('does not pair across shared context lines', () => {
  const lines = linesFromPatch(`@@ -1,2 +1,2 @@
-const retries = 1;
 unchanged();
+const retries = 2;`);
  expect(buildWordDiffPairMap(lines).size).toBe(0);
});

it('prefers the best candidate without pairing two lines to it', () => {
  const lines = linesFromPatch(`@@ -1,2 +1 @@
-const next = this.calculatePosition(previous);
-const current = this.calculatePosition(previous);
+const current = this.calculatePosition(target);`);

  const pairs = buildWordDiffPairMap(lines);
  expect(pairs.size).toBe(2);
  expect(pairs.get(lines[1])).toBe(lines[2]);
});

it('leaves large rewrites as line-only changes', () => {
  const size = 65;
  const lines = linesFromPatch(
    [
      `@@ -1,${size} +1,${size} @@`,
      ...Array.from({ length: size }, (_, i) => `-const setting${i} = false;`),
      ...Array.from({ length: size }, (_, i) => `+const setting${i} = true;`),
    ].join('\n'),
  );
  expect(buildWordDiffPairMap(lines).size).toBe(0);
});
