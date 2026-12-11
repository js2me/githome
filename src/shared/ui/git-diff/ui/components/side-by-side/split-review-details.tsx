import { observer } from 'mobx-react-lite';
import type { FileGitDiff } from '../../../model/file-git-diff';
import type { SplitReviewLine } from '../../../model/side-by-side/review-rows';
import { DiffRowFrame } from '../virtual-diff-body/diff-row-frame';

export const SplitReviewDetails = observer(
  ({ file, line }: { file: FileGitDiff; line: SplitReviewLine }) => {
    const { index, row, threads } = line;
    const form = file.rows.commentForm;
    const ai = file.ai;
    const showAi = row.lineKey && ai?.lineAnchor?.endKey === row.lineKey;
    const showLineExtras = showAi || form?.index === index;
    const visibleThreads = threads.filter(
      (thread) =>
        file.rows.isThreadExpanded(thread.row.thread) ||
        form?.index === thread.index,
    );
    if (!showLineExtras && !visibleThreads.length) return null;

    return (
      <tr>
        <td colSpan={2}>
          {showLineExtras && (
            <DiffRowFrame file={file} row={row} index={index} hideRow />
          )}
          {visibleThreads.map((thread) => (
            <DiffRowFrame key={thread.row.id} file={file} {...thread} />
          ))}
        </td>
      </tr>
    );
  },
);
