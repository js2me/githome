import { cn } from '@/shared/lib/cn';
import type { FileGitDiff } from '../../../model/file-git-diff';
import type { SplitDiffRow } from '../../../model/side-by-side/align-lines';
import type { SplitReviewLine } from '../../../model/side-by-side/review-rows';
import { DiffLineContent } from '../diff-rows/lines/diff-line-content';
import { VirtualDiffRowView } from '../virtual-diff-body/virtual-diff-row-view';

export const DiffSplitCell = ({
  side,
  cell,
  review,
  file,
}: {
  side: 'old' | 'new';
  cell: SplitDiffRow[number];
  review?: SplitReviewLine;
  file: FileGitDiff;
}) => {
  const line = cell?.line;
  const removed = line?.type === 'delete';
  const added = line?.type === 'add';
  return (
    <td
      className={cn(
        'align-top',
        side === 'old' && 'border-[var(--diff-border)] border-r',
        removed && 'bg-[var(--diff-line-removed)]',
        added && 'bg-[var(--diff-line-added)]',
        !cell && 'git-diff-split-placeholder',
      )}
    >
      {review ? (
        <>
          <VirtualDiffRowView row={review.row} file={file} splitSide={side} />
          {cell?.noNewline && (
            <div className="git-diff-split-marker text-fg-muted">
              {cell.noNewline}
            </div>
          )}
        </>
      ) : (
        cell && (
          <div className="flex">
            <span className="w-[var(--diff-split-number-width)] shrink-0 select-none px-1 text-right text-[var(--diff-line-num-text)] sm:px-2">
              {side === 'old' ? cell.line.oldLine : cell.line.newLine}
            </span>
            <span
              aria-hidden="true"
              className={cn(
                'w-[1.5ch] shrink-0 select-none',
                removed && 'text-[var(--diff-prefix-removed)]',
                added && 'text-[var(--diff-prefix-added)]',
              )}
            >
              {removed ? '−' : added ? '+' : ''}
            </span>
            <div className="wrap-anywhere min-w-0 whitespace-pre-wrap pr-2 text-[var(--diff-source-text,var(--diff-code-text))] [&_:is(.git-diff-inline-added,.git-diff-inline-removed)]:box-decoration-clone">
              <DiffLineContent
                line={cell.line}
                pairedLine={cell.pairedLine ?? null}
                syntaxSide={side}
              />
              {cell.noNewline && (
                <span className="block text-fg-muted">{cell.noNewline}</span>
              )}
            </div>
          </div>
        )
      )}
    </td>
  );
};
