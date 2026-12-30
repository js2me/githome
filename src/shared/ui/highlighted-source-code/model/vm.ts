import {
  actionBound,
  compareShallow,
  computed,
  observableRef,
  reaction,
  runInAction,
} from '@xmob/core';
import type { JSX } from 'solid-js';
import type { ElementRef } from '@/shared/lib/solid/dom';
import { getLanguageFromPath } from '@/shared/lib/syntax-highlight/languages/supported-languages';
import {
  highlightCodeBlockTokens,
  type SyntaxToken,
} from '@/shared/lib/syntax-highlight/shiki-highlighter';
import { VM } from '@/shared/lib/view-models/vm';
import type { SourceCodeReview } from '../ui/components/review-code';
export interface HighlightedSourceCodePayload {
  filePath: string;
  lineOffset?: number;
  content: string;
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
}
export class HighlightedSourceCodeVM extends VM<HighlightedSourceCodePayload> {
  @observableRef
  accessor highlightedLines: SyntaxToken[][] | null = null;
  @computed
  get lines() {
    const { content } = this.payload;
    if (!content) return [];
    const lines = content.split(/\r?\n/);
    // A terminal newline ends the last source line; it doesn't add another one.
    if (lines.at(-1) === '') lines.pop();
    return lines;
  }
  @computed
  get tokens() {
    return this.highlightedLines?.flatMap((line, index) =>
      index
        ? [
            {
              content: '\n',
            },
            ...line,
          ]
        : line,
    );
  }
  private highlightGeneration = 0;
  willMount() {
    reaction(
      () => ({
        content: this.payload.content,
        filePath: this.payload.filePath,
        theme: this.globals.stores.theme.syntaxTheme,
      }),
      () => {
        void this.highlight();
      },
      {
        equals: compareShallow,
        fireImmediately: true,
        signal: this.unmountSignal,
      },
    );
  }
  @actionBound
  private async highlight() {
    const generation = ++this.highlightGeneration;
    const { content, filePath } = this.payload;
    const language = getLanguageFromPath(filePath);
    this.highlightedLines = null;
    if (!content || !language) return;
    try {
      const lines = await highlightCodeBlockTokens(
        content,
        language,
        this.globals.stores.theme.syntaxTheme,
      );
      if (
        generation === this.highlightGeneration &&
        !this.unmountSignal.aborted
      ) {
        runInAction(() => {
          this.highlightedLines = lines;
        });
      }
    } catch {
      // Keep the source visible as plain text when tokenization fails.
    }
  }
}
