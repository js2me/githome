import type { FileGitDiff } from '../../../model/file-git-diff';
import type { SplitDiffRow } from '../../../model/side-by-side/align-lines';
import { DiffSplitRow } from './diff-split-row';
export const DiffSplitHunk = (props: {
  header?: string;
  rows: SplitDiffRow[];
  file: FileGitDiff;
}) => {
  return (
    <>
      {props.header && (
        <tr>
          <td
            colSpan={2}
            class="wrap-anywhere bg-[var(--diff-hunk-bg)] px-3 py-0.5 text-[var(--diff-hunk-text)]"
          >
            {props.header}
          </td>
        </tr>
      )}
      {props.rows.map((row) => (
        <DiffSplitRow row={row} file={props.file} />
      ))}
    </>
  );
};
