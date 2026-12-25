import { Show } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import type { FileGitDiff } from '../../../model/file-git-diff';
import type { SplitDiffRow } from '../../../model/side-by-side/align-lines';
import type { SplitReviewLine } from '../../../model/side-by-side/review-rows';
import { DiffLineContent } from '../diff-rows/lines/diff-line-content';
import { VirtualDiffRowView } from '../virtual-diff-body/virtual-diff-row-view';
export const DiffSplitCell = (props: {
  side: 'old' | 'new';
  cell: SplitDiffRow[number];
  review?: SplitReviewLine;
  file: FileGitDiff;
}) => {
  const removed = () => props.cell?.line?.type === 'delete';
  const added = () => props.cell?.line?.type === 'add';
  return (
    <td
      class={cn(
        'align-top',
        props.side === 'old' && 'border-[var(--diff-border)] border-r',
        removed() && 'bg-[var(--diff-line-removed)]',
        added() && 'bg-[var(--diff-line-added)]',
        !props.cell && 'git-diff-split-placeholder',
      )}
    >
      {props.review ? (
        <>
          <Show when={props.review.row} keyed>
            {(row) => (
              <VirtualDiffRowView
                row={row}
                file={props.file}
                splitSide={props.side}
              />
            )}
          </Show>
          {props.cell?.noNewline && (
            <div class="git-diff-split-marker text-fg-muted">
              {props.cell.noNewline}
            </div>
          )}
        </>
      ) : (
        props.cell && (
          <div class="flex">
            <span class="w-[var(--diff-split-number-width)] shrink-0 select-none px-1 text-right text-[var(--diff-line-num-text)] sm:px-2">
              {props.side === 'old'
                ? props.cell.line.oldLine
                : props.cell.line.newLine}
            </span>
            <span
              aria-hidden="true"
              class={cn(
                'w-[1.5ch] shrink-0 select-none',
                removed() && 'text-[var(--diff-prefix-removed)]',
                added() && 'text-[var(--diff-prefix-added)]',
              )}
            >
              {removed() ? '−' : added() ? '+' : ''}
            </span>
            <div class="wrap-anywhere min-w-0 whitespace-pre-wrap pr-2 text-[var(--diff-source-text,var(--diff-code-text))] [&_:is(.git-diff-inline-added,.git-diff-inline-removed)]:box-decoration-clone">
              <DiffLineContent
                line={props.cell.line}
                pairedLine={props.cell.pairedLine ?? null}
                syntaxSide={props.side}
              />
              {props.cell.noNewline && (
                <span class="block text-fg-muted">{props.cell.noNewline}</span>
              )}
            </div>
          </div>
        )
      )}
    </td>
  );
};
