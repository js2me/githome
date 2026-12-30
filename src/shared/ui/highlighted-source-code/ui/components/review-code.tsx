import type { JSX } from 'solid-js';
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
  editor?: () => JSX.Element;
  disabled?: boolean;
}
export const ReviewSourceCode = (props: {
  lines: string[];
  lineOffset?: number;
  tokens: SyntaxToken[][] | null;
  lineAnnotations?: ReadonlyMap<number, JSX.Element>;
  renderCodeOverlay?: (line: number, text: string) => JSX.Element;
  renderLineActions?: (line: number, text: string) => JSX.Element;
  onSelectLine?: (line: number, extend: boolean) => void;
  review?: SourceCodeReview;
  linkedRange?: {
    start: number;
    end: number;
  };
  linkedLineRef?: ElementRef<HTMLDivElement>;
}) => {
  return (
    <div class="min-w-0">
      {props.lines.map((text, index) => {
        const line = index + 1;
        const displayLine = line + (props.lineOffset ?? 0);
        const firstLinkedLine = () => props.linkedRange?.start === line;
        const canComment = props.review?.canComment(line);
        const selected =
          props.review?.selection &&
          line >= props.review.selection.start &&
          line <= props.review.selection.end;
        const linked = () =>
          props.linkedRange &&
          line >= props.linkedRange.start &&
          line <= props.linkedRange.end;
        const lineTokens = props.tokens?.[index];
        const overlay = props.renderCodeOverlay?.(displayLine, text);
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
                props.renderLineActions
                  ? 'grid-cols-[5ch_auto_minmax(0,1fr)] lg:grid-cols-[4rem_auto_minmax(0,1fr)]'
                  : 'grid-cols-[5ch_minmax(0,1fr)] lg:grid-cols-[4rem_minmax(0,1fr)]',
                (selected || linked()) && 'bg-info-surface',
              )}
              data-source-line={line}
              data-source-linked-line={linked() || undefined}
              tabIndex={firstLinkedLine() ? -1 : undefined}
              ref={(element) =>
                bindElement(element, () =>
                  firstLinkedLine() ? props.linkedLineRef : undefined,
                )
              }
              style={{
                'font-size': `${codeFontSizeKey.value}px`,
              }}
            >
              {canComment && props.review ? (
                <button
                  type="button"
                  class="flex h-[1.625em] select-none items-center justify-end gap-1 px-0.5 text-fg-muted tabular-nums hover:bg-info-surface hover:text-fg-default focus-visible:outline focus-visible:outline-accent-blue disabled:cursor-not-allowed lg:justify-between lg:px-2"
                  title={label}
                  aria-label={label}
                  aria-pressed={Boolean(selected)}
                  disabled={props.review.disabled}
                  data-source-comment-line={line}
                  onClick={(event) =>
                    props.review!.onSelect(line, event.shiftKey)
                  }
                >
                  <Plus
                    className="hidden size-3 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 lg:block"
                    aria-hidden="true"
                  />
                  {line}
                </button>
              ) : props.onSelectLine ? (
                <button
                  type="button"
                  class="h-[1.625em] select-none px-0.5 text-end text-fg-muted tabular-nums hover:bg-info-surface hover:text-fg-default focus-visible:outline focus-visible:outline-accent-blue lg:px-2"
                  title={t('files.selectLineHint')}
                  aria-label={t('files.selectLine', { line: displayLine })}
                  aria-pressed={Boolean(linked())}
                  data-source-select-line={line}
                  onClick={(event) =>
                    props.onSelectLine?.(line, event.shiftKey)
                  }
                >
                  {displayLine}
                </button>
              ) : (
                <span
                  class="select-none px-0.5 text-end text-fg-muted tabular-nums lg:px-2"
                  aria-hidden="true"
                >
                  {displayLine}
                </span>
              )}
              {props.renderLineActions?.(line, text)}
              {overlay ? (
                <div class="relative min-w-0">
                  {overlay}
                  {code}
                </div>
              ) : (
                code
              )}
            </div>
            {props.lineAnnotations?.get(line)}
            {props.review?.selection?.end === line && props.review.editor?.()}
          </>
        );
      })}
    </div>
  );
};
