import { useCreateViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import {
  codeFontSizeKey,
  wrapSourceCodeKey,
} from '@/shared/lib/code-view-preferences';
import { HighlightedSourceCodeVM } from '../model/vm';
import { ReviewSourceCode } from './components/review-code';
import { sourceTokenSpans } from './components/token-spans';
export const HighlightedSourceCode = (
  props: HighlightedSourceCodeVM['payload'],
) => {
  const model = useCreateViewModel(HighlightedSourceCodeVM, () => ({
    filePath: props.filePath,
    content: props.content,
  }));
  return (
    <Show
      when={
        props.review ||
        props.onSelectLine ||
        props.linkedRange ||
        props.lineAnnotations?.size ||
        props.renderLineActions ||
        props.renderCodeOverlay
      }
      fallback={
        <pre
          data-source-code-block=""
          class={cn(
            'm-0 overflow-auto font-mono text-slate-800 leading-relaxed dark:text-slate-300',
            wrapSourceCodeKey.value
              ? 'whitespace-pre-wrap [overflow-wrap:anywhere]'
              : 'whitespace-pre',
          )}
          style={{
            'font-size': `${codeFontSizeKey.value}px`,
          }}
        >
          {model.tokens ? (
            <code>{sourceTokenSpans(model.tokens)}</code>
          ) : (
            model.payload.content
          )}
        </pre>
      }
    >
      <ReviewSourceCode
        lines={model.lines}
        lineOffset={props.lineOffset}
        tokens={model.highlightedLines}
        review={props.review}
        lineAnnotations={props.lineAnnotations}
        renderLineActions={props.renderLineActions}
        onSelectLine={props.onSelectLine}
        renderCodeOverlay={props.renderCodeOverlay}
        linkedRange={props.linkedRange}
        linkedLineRef={props.linkedLineRef}
      />
    </Show>
  );
};
