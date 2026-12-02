import { describe, expect, it } from 'vitest';
import type { GitLabMergeRequestChangeDC } from '@/shared/api/gitlab';
import { getMrDiffStats } from './mr-diff-stats';

const change = (
  fields: Partial<GitLabMergeRequestChangeDC>,
): GitLabMergeRequestChangeDC => ({
  old_path: 'file.ts',
  new_path: 'file.ts',
  diff: '',
  new_file: false,
  renamed_file: false,
  deleted_file: false,
  ...fields,
});

describe('getMrDiffStats', () => {
  it('sums patches and server counts without counting image lines', () => {
    const diff =
      '--- a/file.ts\n+++ b/file.ts\n@@ -1 +1,2 @@\n-old\n+new\n+more';
    expect(
      getMrDiffStats([
        change({ diff, added_lines: 1 }),
        change({ collapsed: true, added_lines: 12, removed_lines: 3 }),
        change({ new_path: 'image.png', added_lines: 99, diff }),
      ]),
    ).toEqual({
      files: 3,
      filesCapped: false,
      additions: 14,
      deletions: 4,
      partial: false,
    });
  });

  it('marks totals partial when GitLab omits files or line counts', () => {
    const changes = [change({ too_large: true, added_lines: 19 })];
    expect(getMrDiffStats(changes)).toMatchObject({
      files: 1,
      additions: 19,
      partial: true,
    });
    expect(getMrDiffStats([], '1000+')).toMatchObject({
      files: 1000,
      filesCapped: true,
      partial: true,
    });
    expect(getMrDiffStats([], '598')).toMatchObject({
      files: 598,
      filesCapped: false,
      partial: true,
    });
  });
});
