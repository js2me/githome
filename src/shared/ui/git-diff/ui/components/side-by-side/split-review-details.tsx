import { createMemo } from 'solid-js';
import type { FileGitDiff } from '../../../model/file-git-diff';
import type { SplitReviewLine } from '../../../model/side-by-side/review-rows';
import { DiffRowFrame } from '../virtual-diff-body/diff-row-frame';
export const SplitReviewDetails = (props: {
  file: FileGitDiff;
  line: SplitReviewLine;
}) => {
  const showAi = () =>
    props.line.row.lineKey &&
    props.file.ai?.lineAnchor?.endKey === props.line.row.lineKey;
  const showLineExtras = () =>
    showAi() || props.file.rows.commentForm?.index === props.line.index;
  const visibleThreads = createMemo(() =>
    props.line.threads.filter(
      (thread) =>
        props.file.rows.isThreadExpanded(thread.row.thread) ||
        props.file.rows.commentForm?.index === thread.index,
    ),
  );
  return (
    <>
      {(() => {
        if (!showLineExtras() && !visibleThreads().length) return null;
        return (
          <tr>
            <td colSpan={2}>
              {showLineExtras() && (
                <DiffRowFrame
                  file={props.file}
                  row={props.line.row}
                  index={props.line.index}
                  hideRow
                />
              )}
              {visibleThreads().map((thread) => (
                <DiffRowFrame file={props.file} {...thread} />
              ))}
            </td>
          </tr>
        );
      })()}
    </>
  );
};
