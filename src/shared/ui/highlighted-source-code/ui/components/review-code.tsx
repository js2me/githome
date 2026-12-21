import { Plus } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { Fragment, type ReactNode, type RefCallback } from 'react';
import { cn } from '@/shared/lib/cn';
import {
  codeFontSizeKey,
  wrapSourceCodeKey,
} from '@/shared/lib/code-view-preferences';
import { t } from '@/shared/lib/i18n';
import type { SyntaxToken } from '@/shared/lib/syntax-highlight/shiki-highlighter';
import { sourceTokenSpans } from './token-spans';

export interface SourceCodeReview {
  canComment: (line: number) => boolean;
  onSelect: (line: number, extend: boolean) => void;
  selection?: { start: number; end: number };
  editor?: ReactNode;
  disabled?: boolean;
}

export const ReviewSourceCode = observer(
  ({
    lines,
    lineOffset = 0,
    tokens,
    review,
    lineAnnotations,
    renderLineActions,
    renderCodeOverlay,
    linkedRange,
    linkedLineRef,
  }: {
    lines: string[];
    lineOffset?: number;
    tokens: SyntaxToken[][] | null;
    lineAnnotations?: ReadonlyMap<number, ReactNode>;
    renderCodeOverlay?: (line: number, text: string) => ReactNode;
    renderLineActions?: (line: number, text: string) => ReactNode;
    review?: SourceCodeReview;
    linkedRange?: { start: number; end: number };
    linkedLineRef?: RefCallback<HTMLDivElement>;
  }) => (
    <div className="min-w-0">
      {lines.map((text, index) => {
        const line = index + 1;
        const firstLinkedLine = linkedRange?.start === line;
        const canComment = review?.canComment(line);
        const selected =
          review?.selection &&
          line >= review.selection.start &&
          line <= review.selection.end;
        const linked =
          linkedRange && line >= linkedRange.start && line <= linkedRange.end;
        const lineTokens = tokens?.[index];
        const overlay = renderCodeOverlay?.(line + lineOffset, text);
        const label = `${t('diff.addAComment')} · ${line}`;
        const code = (
          <code
            data-source-line-code={line}
            className={cn(
              'min-w-0',
              wrapSourceCodeKey.value
                ? 'whitespace-pre-wrap [overflow-wrap:anywhere]'
                : 'whitespace-pre',
            )}
          >
            {lineTokens?.length ? sourceTokenSpans(lineTokens) : text}
          </code>
        );
        return (
          <Fragment key={line}>
            <div
              className={cn(
                'group grid min-h-[1.625em] items-start font-mono text-slate-800 leading-relaxed dark:text-slate-300',
                renderLineActions
                  ? 'grid-cols-[5ch_auto_minmax(0,1fr)] lg:grid-cols-[4rem_auto_minmax(0,1fr)]'
                  : 'grid-cols-[5ch_minmax(0,1fr)] lg:grid-cols-[4rem_minmax(0,1fr)]',
                (selected || linked) && 'bg-info-surface',
              )}
              data-source-line={line}
              data-source-linked-line={linked || undefined}
              tabIndex={firstLinkedLine ? -1 : undefined}
              ref={firstLinkedLine ? linkedLineRef : undefined}
              style={{ fontSize: `${codeFontSizeKey.value}px` }}
            >
              {canComment && review ? (
                <button
                  type="button"
                  className="flex h-[1.625em] select-none items-center justify-end gap-1 px-0.5 text-fg-muted tabular-nums hover:bg-info-surface hover:text-fg-default focus-visible:outline focus-visible:outline-accent-blue disabled:cursor-not-allowed lg:justify-between lg:px-2"
                  title={label}
                  aria-label={label}
                  aria-pressed={Boolean(selected)}
                  disabled={review.disabled}
                  data-source-comment-line={line}
                  onClick={(event) => review.onSelect(line, event.shiftKey)}
                >
                  <Plus
                    className="hidden size-3 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 lg:block"
                    aria-hidden
                  />
                  {line}
                </button>
              ) : (
                <span
                  className="select-none px-0.5 text-end text-fg-muted tabular-nums lg:px-2"
                  aria-hidden
                >
                  {line + lineOffset}
                </span>
              )}
              {renderLineActions?.(line, text)}
              {overlay ? (
                <div className="relative min-w-0">
                  {overlay}
                  {code}
                </div>
              ) : (
                code
              )}
            </div>
            {lineAnnotations?.get(line)}
            {review?.selection?.end === line && review.editor}
          </Fragment>
        );
      })}
    </div>
  ),
);
