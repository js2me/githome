import { describe, expect, it } from 'vitest';
import { parseUnifiedDiff } from '@/shared/lib/diff/parse-unified-diff';
import { parseBitbucketDiff } from './diff';

describe('Bitbucket raw pull request diff', () => {
  it('converts Git paths and preserves content that looks like file headers', () => {
    const [file] = parseBitbucketDiff(
      [
        'diff --git "a/old file.txt" "b/new file.txt"',
        'rename from old file.txt',
        'rename to new file.txt',
        '--- a/old file.txt',
        '+++ b/new file.txt',
        '@@ -1 +1 @@',
        '---old text',
        '+++new text',
        '',
      ].join('\n'),
    );
    expect(file).toMatchObject({
      old_path: 'old file.txt',
      new_path: 'new file.txt',
      renamed_file: true,
      added_lines: 1,
      removed_lines: 1,
    });
    expect(parseUnifiedDiff(file.diff).hunks[0].lines).toEqual([
      { type: 'delete', text: '--old text', oldLine: 1, newLine: null },
      { type: 'add', text: '++new text', oldLine: null, newLine: 1 },
    ]);
  });

  it('retains zero-start ranges, added paths, and deleted paths', () => {
    const files = parseBitbucketDiff(
      [
        'diff --git a/new b/new',
        'new file mode 100644',
        '--- /dev/null',
        '+++ b/new',
        '@@ -0,0 +1 @@',
        '+new',
        'diff --git a/old b/old',
        'deleted file mode 100644',
        '--- a/old',
        '+++ /dev/null',
        '@@ -1 +0,0 @@',
        '-old',
        '',
      ].join('\n'),
    );
    expect(files).toMatchObject([
      {
        old_path: 'new',
        new_path: 'new',
        new_file: true,
        diff: '@@ -0,0 +1,1 @@\n+new',
      },
      {
        old_path: 'old',
        new_path: 'old',
        deleted_file: true,
        diff: '@@ -1,1 +0,0 @@\n-old',
      },
    ]);
  });
});
