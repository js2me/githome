import type { FileGitDiff } from '../../../model/file-git-diff';
import type { SplitDiffRow } from '../../../model/side-by-side/align-lines';
import { DiffSplitRow } from './diff-split-row';
export const DiffSplitHunk = (_props: {
  header?: string;
  rows: SplitDiffRow[];
  file: FileGitDiff;
}) => {
  return (
    <>
      {_props.header && (
        <tr>
          <td
            colSpan={2}
            class="wrap-anywhere bg-[var(--diff-hunk-bg)] px-3 py-0.5 text-[var(--diff-hunk-text)]"
          >
            {_props.header}
          </td>
        </tr>
      )}
      {_props.rows.map((row) => (
        <DiffSplitRow row={row} file={_props.file} />
      ))}
    </>
  );
};
