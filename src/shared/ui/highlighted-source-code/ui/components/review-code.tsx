import { type JSX, mergeProps } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import {
  codeFontSizeKey,
  wrapSourceCodeKey,
} from '@/shared/lib/code-view-preferences';
import { t } from '@/shared/lib/i18n';
import { bindElement, type ElementRef } from '@/shared/lib/solid/dom';
import { Plus } from '@/shared/lib/solid/icons';
import type { SyntaxToken } from '@/shared/lib/syntax-highlight/shiki-highlighter';
import { sourceTokenSpans } from './token-spans';
export interface SourceCodeReview {
  canComment: (line: number) => boolean;
  onSelect: (line: number, extend: boolean) => void;
  selection?: {
    start: number;
    end: number;
  };
  editor?: JSX.Element;
  disabled?: boolean;
}
export const ReviewSourceCode = (_props: {
  lines: string[];
  lineOffset?: number;
  tokens: SyntaxToken[][] | null;
  lineAnnotations?: ReadonlyMap<number, JSX.Element>;
  renderCodeOverlay?: (line: number, text: string) => JSX.Element;
  renderLineActions?: (line: number, text: string) => JSX.Element;
  review?: SourceCodeReview;
  linkedRange?: {
    start: number;
    end: number;
  };
  linkedLineRef?: ElementRef<HTMLDivElement>;
}) => {
  const _values = mergeProps(
    {
      lineOffset: 0,
    },
    _props,
  );
  return (
    <div class="min-w-0">
      {_values.lines.map((text, index) => {
        const line = index + 1;
        const firstLinkedLine = _values.linkedRange?.start === line;
        const canComment = _values.review?.canComment(line);
        const selected =
          _values.review?.selection &&
          line >= _values.review.selection.start &&
          line <= _values.review.selection.end;
        const linked =
          _values.linkedRange &&
          line >= _values.linkedRange.start &&
          line <= _values.linkedRange.end;
        const lineTokens = _values.tokens?.[index];
        const overlay = _values.renderCodeOverlay?.(
          line + _values.lineOffset,
          text,
        );
        const label = `${t('diff.addAComment')} · ${line}`;
        const code = (
          <code
            data-source-line-code={line}
            class={cn(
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
          <>
            <div
              class={cn(
                'group grid min-h-[1.625em] items-start font-mono text-slate-800 leading-relaxed dark:text-slate-300',
                _values.renderLineActions
                  ? 'grid-cols-[5ch_auto_minmax(0,1fr)] lg:grid-cols-[4rem_auto_minmax(0,1fr)]'
                  : 'grid-cols-[5ch_minmax(0,1fr)] lg:grid-cols-[4rem_minmax(0,1fr)]',
                (selected || linked) && 'bg-info-surface',
              )}
              data-source-line={line}
              data-source-linked-line={linked || undefined}
              tabIndex={firstLinkedLine ? -1 : undefined}
              ref={(element) =>
                bindElement(element, () =>
                  firstLinkedLine ? _values.linkedLineRef : undefined,
                )
              }
              style={{
                'font-size': `${codeFontSizeKey.value}px`,
              }}
            >
              {canComment && _values.review ? (
                <button
                  type="button"
                  class="flex h-[1.625em] select-none items-center justify-end gap-1 px-0.5 text-fg-muted tabular-nums hover:bg-info-surface hover:text-fg-default focus-visible:outline focus-visible:outline-accent-blue disabled:cursor-not-allowed lg:justify-between lg:px-2"
                  title={label}
                  aria-label={label}
                  aria-pressed={Boolean(selected)}
                  disabled={_values.review.disabled}
                  data-source-comment-line={line}
                  onClick={(event) =>
                    _values.review!.onSelect(line, event.shiftKey)
                  }
                >
                  <Plus
                    className="hidden size-3 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 lg:block"
                    aria-hidden="true"
                  />
                  {line}
                </button>
              ) : (
                <span
                  class="select-none px-0.5 text-end text-fg-muted tabular-nums lg:px-2"
                  aria-hidden="true"
                >
                  {line + _values.lineOffset}
                </span>
              )}
              {_values.renderLineActions?.(line, text)}
              {overlay ? (
                <div class="relative min-w-0">
                  {overlay}
                  {code}
                </div>
              ) : (
                code
              )}
            </div>
            {_values.lineAnnotations?.get(line)}
            {_values.review?.selection?.end === line && _values.review.editor}
          </>
        );
      })}
    </div>
  );
};
