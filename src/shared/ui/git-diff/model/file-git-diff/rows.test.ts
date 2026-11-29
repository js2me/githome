import { expect, it } from 'vitest';
import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import { buildDiffVirtualRows } from '@/shared/lib/diff/build-diff-virtual-rows';
import {
  getChangePatchStats,
  parseUnifiedDiff,
} from '@/shared/lib/diff/parse-unified-diff';
import { indexDiffRows } from './rows';

const change: ReviewFileChange = {
  old_path: 'file.ts',
  new_path: 'file.ts',
  diff: '@@ -1 +1 @@\n-before\n+after',
  new_file: false,
  deleted_file: false,
  renamed_file: false,
};

it('places the form after its line threads without adding it to the virtual row order', () => {
  const inline = {
    discussionId: 'inline',
    notes: [],
    resolved: false,
    resolvable: true,
  };
  const orphan = { ...inline, discussionId: 'orphan' };
  const rows = buildDiffVirtualRows({
    change,
    parsed: parseUnifiedDiff(change.diff),
    threadIndex: new Map([
      ['file.ts:new:1', [inline]],
      ['file.ts:new:9', [orphan]],
    ]),
  });
  const { byId, formAfter } = indexDiffRows(rows);
  expect(rows.map(({ type }) => type)).toEqual([
    'hunk',
    'line',
    'line',
    'thread',
    'thread',
  ]);
  expect(formAfter.get('file.ts:new:1')).toBe(byId.get('thread:inline'));
  expect(formAfter.get('file.ts:new:1')).not.toBe(byId.get('thread:orphan'));
  const first = rows[1];
  if (first.type !== 'line') throw new Error('Expected a deleted line');
  expect(first.pairedLine?.text).toBe('after');
  expect(first).not.toHaveProperty('wordDiffSegments');
});

it('reuses raw patch stats while invalidating a changed patch under the same key', () => {
  const file = { ...change };
  const stats = getChangePatchStats(file);
  expect(getChangePatchStats(file)).toBe(stats);
  file.diff = '@@ -0,0 +1,2 @@\n+first\n+second';
  expect(getChangePatchStats(file)).toMatchObject({
    additions: 2,
    deletions: 0,
  });
});
