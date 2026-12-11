import type { FileGitDiff } from '../../../model/file-git-diff';
import {
  getSplitDiffRowKey,
  type SplitDiffRow,
} from '../../../model/side-by-side/align-lines';
import { DiffSplitRow } from './diff-split-row';

export const DiffSplitHunk = ({
  header,
  rows,
  file,
}: {
  header?: string;
  rows: SplitDiffRow[];
  file: FileGitDiff;
}) => (
  <>
    {header && (
      <tr>
        <td
          colSpan={2}
          className="wrap-anywhere bg-[var(--diff-hunk-bg)] px-3 py-0.5 text-[var(--diff-hunk-text)]"
        >
          {header}
        </td>
      </tr>
    )}
    {rows.map((row) => (
      <DiffSplitRow key={getSplitDiffRowKey(row)} row={row} file={file} />
    ))}
  </>
);
