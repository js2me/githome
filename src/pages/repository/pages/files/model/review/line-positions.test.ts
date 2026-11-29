import { describe, expect, it } from 'vitest';
import type { GitLabMergeRequestChangeDC } from '@/shared/api/gitlab';
import { matchMrFileSide, sourceLinePositions } from './line-positions';

const change = (
  diff: string,
  flags: Partial<GitLabMergeRequestChangeDC> = {},
): GitLabMergeRequestChangeDC => ({
  old_path: 'old.ts',
  new_path: 'new.ts',
  diff,
  new_file: false,
  renamed_file: true,
  deleted_file: false,
  ...flags,
});

describe('source review line positions', () => {
  it('maps additions, deletions and context on both versions of a renamed file', () => {
    const file = change(
      '@@ -1,3 +1,4 @@\n same\n-before\n+after\n+extra\n rest',
    );
    const head = sourceLinePositions(file, 'new');
    const base = sourceLinePositions(file, 'old');
    expect(head?.(2)).toEqual({ oldLine: null, newLine: 2, type: 'new' });
    expect(base?.(2)).toEqual({ oldLine: 2, newLine: null, type: 'old' });
    expect(head?.(4)).toEqual({ oldLine: 3, newLine: 4, type: 'new' });
    expect(head?.(30)).toEqual({ oldLine: 29, newLine: 30, type: 'new' });
    expect(base?.(29)).toEqual({ oldLine: 29, newLine: 30, type: 'old' });
  });

  it('handles zero-length hunk sides without shifting the line before the edit', () => {
    const head = sourceLinePositions(
      change('@@ -5,1 +4,0 @@\n-removed'),
      'new',
    );
    expect(head?.(4)?.oldLine).toBe(4);
    expect(head?.(5)?.oldLine).toBe(6);
    const base = sourceLinePositions(change('@@ -4,0 +5,1 @@\n+added'), 'old');
    expect(base?.(4)?.newLine).toBe(4);
    expect(base?.(5)?.newLine).toBe(6);
  });

  it('checks the exact ref and path and rejects incomplete patches', () => {
    const file = change('@@ -1,2 +1 @@\n same');
    const refs = { base_sha: 'base', head_sha: 'head' };
    expect(matchMrFileSide([file], 'new.ts', 'head', refs)?.side).toBe('new');
    expect(matchMrFileSide([file], 'old.ts', 'base', refs)?.side).toBe('old');
    expect(matchMrFileSide([file], 'old.ts', 'head', refs)).toBeUndefined();
    expect(matchMrFileSide([file], 'new.ts', 'another', refs)).toBeUndefined();
    expect(sourceLinePositions(file, 'new')).toBeUndefined();
  });
});
