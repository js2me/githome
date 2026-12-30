import { describe, expect, it } from 'vitest';
import { readComparisonId, resolvePushComparison } from './comparison';

const versions = ['a', 'b'].map((sha, index) => ({
  id: 20 - index,
  base_commit_sha: 'c'.repeat(40),
  start_commit_sha: 'd'.repeat(40),
  head_commit_sha: sha.repeat(40),
  created_at: '2026-12-15T09:00:00Z',
}));

describe('merge request push comparison', () => {
  it('uses the push tips in the requested order, independent of their original bases', () => {
    expect(resolvePushComparison(versions, 19, 20, 7)).toEqual({
      fromId: 19,
      toId: 20,
      sourceProjectId: 7,
      from: 'b'.repeat(40),
      to: 'a'.repeat(40),
    });
    expect(resolvePushComparison(versions, 20, 19, 7)?.to).toEqual(
      'b'.repeat(40),
    );
  });

  it('rejects unknown, duplicate, missing or non-SHA tips before fetching a comparison', () => {
    for (const [from, to] of [
      [18, 20],
      [19, 21],
      [19, 19],
      [20, null],
    ] as const)
      expect(resolvePushComparison(versions, from, to, 7)).toBeUndefined();
    const malformed = [
      { ...versions[0], head_commit_sha: 'main' },
      versions[1],
    ];
    expect(resolvePushComparison(malformed, 19, 20, 7)).toBeUndefined();
  });

  it('keeps a malformed comparison link distinct from a link to the live diff', () => {
    expect(readComparisonId(undefined)).toBeNull();
    expect(readComparisonId('19')).toBe(19);
    for (const id of [
      '',
      '-3',
      '0',
      '1e2',
      'main',
      '002',
      '18446744073709551615',
    ])
      expect(readComparisonId(id)).toBe(-1);
  });
});
