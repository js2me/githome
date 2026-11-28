import { parsePatch } from 'diff';
import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';

const repoPath = (path?: string) =>
  path && path !== '/dev/null' ? path.replace(/^[ab]\//, '') : undefined;

export const parseBitbucketDiff = (source: string): ReviewFileChange[] =>
  parsePatch(source).flatMap((file) => {
    const before = repoPath(file.oldFileName);
    const after = repoPath(file.newFileName);
    const oldPath = before ?? after;
    const newPath = after ?? before;
    if (!oldPath || !newPath) return [];

    let added = 0;
    let removed = 0;
    const hunks = file.hunks.flatMap((hunk) => {
      for (const line of hunk.lines) {
        if (line.startsWith('+')) added++;
        if (line.startsWith('-')) removed++;
      }
      return [
        `@@ -${hunk.oldStart - Number(hunk.oldLines === 0)},${hunk.oldLines} +${hunk.newStart - Number(hunk.newLines === 0)},${hunk.newLines} @@`,
        ...hunk.lines,
      ];
    });
    return [
      {
        old_path: oldPath,
        new_path: newPath,
        diff: hunks.join('\n'),
        new_file: Boolean(file.isCreate || !before),
        renamed_file: Boolean(file.isRename),
        deleted_file: Boolean(file.isDelete || !after),
        a_mode: file.oldMode,
        b_mode: file.newMode,
        added_lines: added,
        removed_lines: removed,
      },
    ];
  });
