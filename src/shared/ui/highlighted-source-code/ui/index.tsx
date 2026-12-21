import { withPropsViewModel } from 'mobx-view-model-react';
import { cn } from '@/shared/lib/cn';
import {
  codeFontSizeKey,
  wrapSourceCodeKey,
} from '@/shared/lib/code-view-preferences';
import { HighlightedSourceCodeVM } from '../model/vm';
import { ReviewSourceCode } from './components/review-code';
import { sourceTokenSpans } from './components/token-spans';

export const HighlightedSourceCode = withPropsViewModel(
  HighlightedSourceCodeVM,
  ({ model }) => {
    const {
      content,
      review,
      lineAnnotations,
      linkedRange,
      linkedLineRef,
      renderLineActions,
      renderCodeOverlay,
    } = model.payload;
    if (
      review ||
      linkedRange ||
      lineAnnotations?.size ||
      renderLineActions ||
      renderCodeOverlay
    )
      return (
        <ReviewSourceCode
          lines={model.lines}
          lineOffset={model.payload.lineOffset}
          tokens={model.highlightedLines}
          review={review}
          lineAnnotations={lineAnnotations}
          renderLineActions={renderLineActions}
          renderCodeOverlay={renderCodeOverlay}
          linkedRange={linkedRange}
          linkedLineRef={linkedLineRef}
        />
      );

    return (
      <pre
        data-source-code-block=""
        className={cn(
          'm-0 overflow-auto font-mono text-slate-800 leading-relaxed dark:text-slate-300',
          wrapSourceCodeKey.value
            ? 'whitespace-pre-wrap [overflow-wrap:anywhere]'
            : 'whitespace-pre',
        )}
        style={{ fontSize: `${codeFontSizeKey.value}px` }}
      >
        {model.tokens ? <code>{sourceTokenSpans(model.tokens)}</code> : content}
      </pre>
    );
  },
);
