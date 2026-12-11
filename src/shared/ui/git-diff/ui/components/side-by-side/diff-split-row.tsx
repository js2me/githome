import { observer } from 'mobx-react-lite';
import type { FileGitDiff } from '../../../model/file-git-diff';
import type { SplitDiffRow } from '../../../model/side-by-side/align-lines';
import { getSplitReviewLineKey } from '../../../model/side-by-side/review-rows';
import { DiffSplitCell } from './diff-split-cell';
import { SplitReviewDetails } from './split-review-details';

export const DiffSplitRow = observer(
  ({
    row: [before, after],
    file,
  }: {
    row: SplitDiffRow;
    file: FileGitDiff;
  }) => {
    const reviewLines = file.comparison.reviewRows.lines;
    const oldReview =
      before && before.line.type !== 'context'
        ? reviewLines.get(getSplitReviewLineKey(before.line))
        : undefined;
    const newReview = after
      ? reviewLines.get(getSplitReviewLineKey(after.line))
      : undefined;
    return (
      <>
        <tr>
          <DiffSplitCell
            side="old"
            cell={before}
            review={oldReview}
            file={file}
          />
          <DiffSplitCell
            side="new"
            cell={after}
            review={newReview}
            file={file}
          />
        </tr>
        {oldReview && <SplitReviewDetails line={oldReview} file={file} />}
        {newReview && <SplitReviewDetails line={newReview} file={file} />}
      </>
    );
  },
);
