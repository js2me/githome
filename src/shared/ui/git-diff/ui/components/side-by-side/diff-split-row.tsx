import { cn } from '@/shared/lib/cn';
import type { SplitDiffRow } from '../../../model/side-by-side/align-lines';
import { DiffLineContent } from '../diff-rows/lines/diff-line-content';

export const DiffSplitRow = ({
  row: [before, after],
}: {
  row: SplitDiffRow;
}) => (
  <tr>
    {(['before', 'after'] as const).map((side) => {
      const cell = side === 'before' ? before : after;
      const line = cell?.line;
      const removed = line?.type === 'delete';
      const added = line?.type === 'add';
      return (
        <td
          key={side}
          className={cn(
            'align-top',
            side === 'before' && 'border-[var(--diff-border)] border-r',
            removed && 'bg-[var(--diff-line-removed)]',
            added && 'bg-[var(--diff-line-added)]',
            !cell && 'bg-[var(--diff-hunk-bg)]',
          )}
        >
          {line && (
            <div className="flex">
              <span className="min-w-[4ch] shrink-0 select-none px-1 text-right text-[var(--diff-line-num-text)] sm:min-w-[6ch] sm:px-2">
                {side === 'before' ? line.oldLine : line.newLine}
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
                  line={line}
                  pairedLine={cell.pairedLine ?? null}
                  syntaxSide={side === 'before' ? 'old' : 'new'}
                />
                {cell.noNewline && (
                  <span className="block text-fg-muted">{cell.noNewline}</span>
                )}
              </div>
            </div>
          )}
        </td>
      );
    })}
  </tr>
);
