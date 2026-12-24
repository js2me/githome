import { cn } from '@/shared/lib/cn';
import { derived } from '@/shared/lib/solid/dom';
import type { FileGitDiff } from '../../../model/file-git-diff';
import type { SplitDiffRow } from '../../../model/side-by-side/align-lines';
import type { SplitReviewLine } from '../../../model/side-by-side/review-rows';
import { DiffLineContent } from '../diff-rows/lines/diff-line-content';
import { VirtualDiffRowView } from '../virtual-diff-body/virtual-diff-row-view';
export const DiffSplitCell = (_props: {
  side: 'old' | 'new';
  cell: SplitDiffRow[number];
  review?: SplitReviewLine;
  file: FileGitDiff;
}) => {
  const line = derived(() => _props.cell?.line);
  const removed = derived(() => line.value?.type === 'delete');
  const added = derived(() => line.value?.type === 'add');
  return (
    <td
      class={cn(
        'align-top',
        _props.side === 'old' && 'border-[var(--diff-border)] border-r',
        removed.value && 'bg-[var(--diff-line-removed)]',
        added.value && 'bg-[var(--diff-line-added)]',
        !_props.cell && 'git-diff-split-placeholder',
      )}
    >
      {_props.review ? (
        <>
          <VirtualDiffRowView
            row={_props.review.row}
            file={_props.file}
            splitSide={_props.side}
          />
          {_props.cell?.noNewline && (
            <div class="git-diff-split-marker text-fg-muted">
              {_props.cell.noNewline}
            </div>
          )}
        </>
      ) : (
        _props.cell && (
          <div class="flex">
            <span class="w-[var(--diff-split-number-width)] shrink-0 select-none px-1 text-right text-[var(--diff-line-num-text)] sm:px-2">
              {_props.side === 'old'
                ? _props.cell.line.oldLine
                : _props.cell.line.newLine}
            </span>
            <span
              aria-hidden="true"
              class={cn(
                'w-[1.5ch] shrink-0 select-none',
                removed.value && 'text-[var(--diff-prefix-removed)]',
                added.value && 'text-[var(--diff-prefix-added)]',
              )}
            >
              {removed.value ? '−' : added.value ? '+' : ''}
            </span>
            <div class="wrap-anywhere min-w-0 whitespace-pre-wrap pr-2 text-[var(--diff-source-text,var(--diff-code-text))] [&_:is(.git-diff-inline-added,.git-diff-inline-removed)]:box-decoration-clone">
              <DiffLineContent
                line={_props.cell.line}
                pairedLine={_props.cell.pairedLine ?? null}
                syntaxSide={_props.side}
              />
              {_props.cell.noNewline && (
                <span class="block text-fg-muted">{_props.cell.noNewline}</span>
              )}
            </div>
          </div>
        )
      )}
    </td>
  );
};
