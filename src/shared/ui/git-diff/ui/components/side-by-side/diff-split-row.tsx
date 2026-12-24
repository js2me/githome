import { derived } from '@/shared/lib/solid/dom';
import type { FileGitDiff } from '../../../model/file-git-diff';
import type { SplitDiffRow } from '../../../model/side-by-side/align-lines';
import { getSplitReviewLineKey } from '../../../model/side-by-side/review-rows';
import { DiffSplitCell } from './diff-split-cell';
import { SplitReviewDetails } from './split-review-details';
export const DiffSplitRow = (_props: {
  row: SplitDiffRow;
  file: FileGitDiff;
}) => {
  const [before, after] = _props.row;
  const reviewLines = derived(() => _props.file.comparison.reviewRows.lines);
  const oldReview = derived(() =>
    before && before.line.type !== 'context'
      ? reviewLines.value.get(getSplitReviewLineKey(before.line))
      : undefined,
  );
  const newReview = derived(() =>
    after
      ? reviewLines.value.get(getSplitReviewLineKey(after.line))
      : undefined,
  );
  return (
    <>
      <tr>
        <DiffSplitCell
          side="old"
          cell={before}
          review={oldReview.value}
          file={_props.file}
        />
        <DiffSplitCell
          side="new"
          cell={after}
          review={newReview.value}
          file={_props.file}
        />
      </tr>
      {oldReview.value && (
        <SplitReviewDetails line={oldReview.value} file={_props.file} />
      )}
      {newReview.value && (
        <SplitReviewDetails line={newReview.value} file={_props.file} />
      )}
    </>
  );
};
