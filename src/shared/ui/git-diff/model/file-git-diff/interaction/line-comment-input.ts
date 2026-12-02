import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import type { VirtualDiffRow } from '@/shared/lib/diff/build-diff-virtual-rows';
import {
  type DiffLineSelection,
  getLineFromVirtualRows,
  normalizeDiffLineSelection,
} from '@/shared/lib/diff/diff-line-selection';
import { getDiffLineSide } from '@/shared/lib/gitlab/diff/line-code';
import type { CreateDiffCommentInput } from '@/shared/lib/gitlab/discussions/diff-comment';

export function getLineCommentInput(
  change: Pick<ReviewFileChange, 'old_path' | 'new_path'>,
  rows: VirtualDiffRow[],
  orderedLineKeys: string[],
  selection: DiffLineSelection,
  body: string,
): CreateDiffCommentInput | undefined {
  const { startKey, endKey } = normalizeDiffLineSelection(
    selection.startKey,
    selection.endKey,
    orderedLineKeys,
  );
  const start = getLineFromVirtualRows(rows, startKey);
  const end = getLineFromVirtualRows(rows, endKey);
  if (!start || !end) return undefined;

  return {
    body,
    oldPath: change.old_path,
    newPath: change.new_path,
    oldLine: end.oldLine,
    newLine: end.newLine,
    ...(startKey !== endKey && {
      lineRange: {
        start: {
          oldLine: start.oldLine,
          newLine: start.newLine,
          type: getDiffLineSide(start),
        },
        end: {
          oldLine: end.oldLine,
          newLine: end.newLine,
          type: getDiffLineSide(end),
        },
      },
    }),
  };
}
