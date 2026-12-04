import { expect, it } from 'vitest';
import { parseUnifiedDiff } from '@/shared/lib/diff/parse-unified-diff';
import { restoreOldLines } from './restore-old-lines';

it('reinserts a deletion after the anchor of an empty new-side range', () => {
  const parsed = parseUnifiedDiff('@@ -2 +1,0 @@\n-deleted');

  expect(restoreOldLines(parsed, ['before', 'after'])).toEqual([
    'before',
    'deleted',
    'after',
  ]);
});

it('rejects a patch that does not match the cached file', () => {
  const parsed = parseUnifiedDiff('@@ -2 +2 @@\n-before\n+after');

  expect(restoreOldLines(parsed, ['prefix', 'different'])).toBeUndefined();
});
