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
    const { content, review, lineAnnotations, linkedRange, linkedLineRef } =
      model.payload;
    if (review || linkedRange || lineAnnotations?.size)
      return (
        <ReviewSourceCode
          lines={model.lines}
          tokens={model.highlightedLines}
          review={review}
          lineAnnotations={lineAnnotations}
          linkedRange={linkedRange}
          linkedLineRef={linkedLineRef}
        />
      );

    return (
      <pre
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
