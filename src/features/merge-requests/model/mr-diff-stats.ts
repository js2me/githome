import type { GitLabMergeRequestChangeDC } from '@/shared/api/gitlab';
import { getChangePatchStats } from '@/shared/lib/diff/parse-unified-diff';
import { isImageChange } from '@/shared/lib/gitlab/diff/is-image-change';

export function getMrDiffStats(
  changes: readonly GitLabMergeRequestChangeDC[],
  changesCount?: string,
) {
  const reported = /^(\d+)(\+)?$/.exec(changesCount ?? '');
  const files = Math.max(changes.length, Number(reported?.[1] ?? 0));
  const filesCapped = Boolean(reported?.[2]);
  let partial = filesCapped || files > changes.length;
  let additions = 0;
  let deletions = 0;

  for (const change of changes) {
    if (isImageChange(change)) continue;
    const patch = getChangePatchStats(change);
    additions += Math.max(change.added_lines ?? 0, patch.additions);
    deletions += Math.max(change.removed_lines ?? 0, patch.deletions);
    if (
      (change.collapsed || change.too_large) &&
      (change.added_lines == null || change.removed_lines == null)
    ) {
      partial = true;
    }
  }

  return { files, filesCapped, additions, deletions, partial };
}
