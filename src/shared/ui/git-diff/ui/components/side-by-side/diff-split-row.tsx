import { createMemo, Show } from 'solid-js';
import type { FileGitDiff } from '../../../model/file-git-diff';
import type { SplitDiffRow } from '../../../model/side-by-side/align-lines';
import { getSplitReviewLineKey } from '../../../model/side-by-side/review-rows';
import { DiffSplitCell } from './diff-split-cell';
import { SplitReviewDetails } from './split-review-details';
export const DiffSplitRow = (props: {
  row: SplitDiffRow;
  file: FileGitDiff;
}) => {
  const [before, after] = props.row;

  const oldReview = createMemo(() =>
    before && before.line.type !== 'context'
      ? props.file.comparison.reviewRows.lines.get(
          getSplitReviewLineKey(before.line),
        )
      : undefined,
  );
  const newReview = createMemo(() =>
    after
      ? props.file.comparison.reviewRows.lines.get(
          getSplitReviewLineKey(after.line),
        )
      : undefined,
  );
  return (
    <>
      <tr>
        <DiffSplitCell
          side="old"
          cell={before}
          review={oldReview()}
          file={props.file}
        />
        <DiffSplitCell
          side="new"
          cell={after}
          review={newReview()}
          file={props.file}
        />
      </tr>
      <Show when={oldReview()}>
        {(beforeReview) => (
          <SplitReviewDetails line={beforeReview()} file={props.file} />
        )}
      </Show>
      <Show when={newReview()}>
        {(afterReview) => (
          <SplitReviewDetails line={afterReview()} file={props.file} />
        )}
      </Show>
    </>
  );
};
