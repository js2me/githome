import { describe, expect, it } from 'vitest';
import type { GitLabMergeRequestChangeDC } from '@/shared/api/gitlab/data-contracts';
import { getMrDiffStats } from '../mr-diff-stats';
import { withoutWhitespaceChanges } from './whitespace';

const whitespace: GitLabMergeRequestChangeDC = {
  old_path: 'example.ts',
  new_path: 'example.ts',
  new_file: false,
  deleted_file: false,
  renamed_file: false,
  diff: '@@ -1 +1 @@\n-\tlet a = 1; \r\n+let a=1;\n',
};

describe('visual whitespace filter', () => {
  it('removes formatting-only files and hunks without mutating the canonical patch or counts', () => {
    const file = Object.freeze({
      ...whitespace,
      added_lines: 3,
      removed_lines: 3,
      diff:
        whitespace.diff +
        '@@ -21,2 +21,2 @@ function run()\n-  unchanged();\n-old();\n+unchanged();\n+next();\n',
    });
    const filtered = withoutWhitespaceChanges([whitespace, file]);
    expect(filtered).toHaveLength(1);
    expect(filtered[0].diff).toBe(
      '@@ -21,2 +21,2 @@ function run()\n unchanged();\n-old();\n+next();\n',
    );
    expect(getMrDiffStats(filtered)).toMatchObject({
      files: 1,
      additions: 1,
      deletions: 1,
    });
    expect(file.diff.startsWith(whitespace.diff)).toBe(true);
    expect(file.added_lines).toBe(3);
  });
  it('preserves the order and line counts when an insertion offsets a formatting change', () => {
    const file = {
      ...whitespace,
      diff: '--- a/file\n+++ b/file\n@@ -1,2 +1,3 @@\n-first()\n- last()\n+first()\n+additional()\n+last()\n',
    };
    expect(withoutWhitespaceChanges([file])[0].diff).toBe(
      '--- a/file\n+++ b/file\n@@ -1,2 +1,3 @@\n first()\n+additional()\n last()\n',
    );
  });
  it('keeps additions, deletions, mode and path changes visible', () => {
    for (const extra of [
      { new_file: true },
      { deleted_file: true },
      { renamed_file: true, new_path: 'renamed.ts' },
      { a_mode: '100644', b_mode: '100755' },
    ]) {
      const file = { ...whitespace, ...extra };
      expect(withoutWhitespaceChanges([file])).toEqual([{ ...file, diff: '' }]);
    }
  });
  it('never hides incomplete, binary, context-only or end-of-file changes', () => {
    for (const extra of [
      { too_large: true },
      { collapsed: true },
      { diff: '' },
      { diff: '@@ invalid @@\n-1 \n+1' },
      { diff: '@@ -1,2 +1,2 @@\n- trimmed()\n+trimmed()' },
      { diff: '@@ -1 +1 @@\n context' },
      { diff: '@@ -1 +1 @@\n-a\n+a \n\\ No newline at end of file' },
      { diff: '@@ -1 +1 @@\n-a\n\\ No newline at end of file\n+a ' },
      { diff: '@@ -5,0 +6 @@\n+ ' },
      { diff: '@@ -5 +5,0 @@\n- ' },
    ]) {
      const file = { ...whitespace, ...extra };
      expect(withoutWhitespaceChanges([file])).toEqual([file]);
    }
  });
});
