import { expect, it, vi } from 'vitest';
import { parseUnifiedDiff } from '@/shared/lib/diff/parse-unified-diff';
import { SplitDiffContext } from './context';
import { getSplitContextGaps, getSplitContextRows } from './context-gaps';

it('does not pad an inconsistent top gap with fake blank lines', () => {
  const { hunks } = parseUnifiedDiff('@@ -178 +198 @@\n-old\n+new');
  expect(getSplitContextGaps(hunks, 200, 220).has('top')).toBe(false);
});

it('finds top, middle, and bottom gaps with independent old and new line numbers', () => {
  const { hunks } = parseUnifiedDiff(
    '@@ -3 +3,2 @@\n shared\n+added\n@@ -8,0 +10 @@\n+also added',
  );
  const gaps = getSplitContextGaps(hunks, 12, 14);
  expect([...gaps.keys()]).toEqual(['top', 'between:0', 'bottom']);
  expect(gaps.get('top')).toMatchObject({
    oldStart: 1,
    newStart: 1,
    hiddenCount: 2,
  });
  expect(gaps.get('between:0')).toMatchObject({
    oldStart: 4,
    newStart: 5,
    hiddenCount: 5,
  });
  expect(gaps.get('bottom')).toMatchObject({
    oldStart: 9,
    newStart: 11,
    hiddenCount: 4,
  });

  const middle = gaps.get('between:0');
  if (!middle) throw new Error('Expected a middle gap');
  const oldLines = Array.from({ length: 12 }, (_, i) => `old ${i + 1}`);
  const newLines = Array.from({ length: 14 }, (_, i) => `new ${i + 1}`);
  expect(
    getSplitContextRows(middle, { oldLines, newLines }, 3, 5).map(
      ([before, after]) => [
        before?.line.oldLine,
        before?.line.text,
        after?.line.newLine,
        after?.line.text,
      ],
    ),
  ).toEqual([
    [7, 'old 7', 8, 'new 8'],
    [8, 'old 8', 9, 'new 9'],
  ]);
});

it('treats a zero-length new range as the position after the referenced line', () => {
  const { hunks } = parseUnifiedDiff(
    '@@ -2,2 +1,0 @@\n-removed\n-also removed',
  );
  expect(getSplitContextGaps(hunks, 6, 4).get('bottom')).toMatchObject({
    oldStart: 4,
    newStart: 2,
    hiddenCount: 3,
  });
  expect(getSplitContextGaps(hunks, 3, 1).has('bottom')).toBe(false);
});

it('expands a middle gap from either end without overlapping or refetching', async () => {
  const patch = '@@ -3 +3 @@\n-old 3\n+new 3\n@@ -65 +65 @@\n-old 65\n+new 65';
  const parsed = parseUnifiedDiff(patch);
  const source = {
    baseRef: 'base',
    headRef: 'head',
    change: {
      old_path: 'file.ts',
      new_path: 'file.ts',
      diff: patch,
      new_file: false,
      deleted_file: false,
      renamed_file: false,
    },
  };
  const load = vi.fn(async () =>
    Array.from({ length: 70 }, (_, i) => `line ${i + 1}`).join('\n'),
  );
  const context = new SplitDiffContext(
    () => parsed,
    () => source,
    () => load,
  );
  const gap = { id: 'between:0' };
  const section = () => context.sections.get(gap.id);

  await context.expand(gap, 'chunk-up');
  expect(section()?.endRows[0][0]?.line.oldLine).toBe(45);
  await context.expand(gap, 'chunk-down');
  expect(section()?.startRows).toHaveLength(20);
  expect(section()?.endRows).toHaveLength(20);
  expect(section()?.collapsed).toBe(true);
  await context.expand(gap, 'chunk-down');
  await context.expand(gap, 'chunk-up');
  expect(section()?.collapsed).toBe(false);
  expect(section()?.startRows).toHaveLength(61);
  expect(section()?.endRows).toEqual([]);
  expect(load).toHaveBeenCalledTimes(2);
});
