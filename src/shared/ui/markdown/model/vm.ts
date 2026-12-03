import { reaction } from 'mobx';
import { createRef } from 'yummies/mobx';
import { enhanceMarkdownCodeBlocks } from '@/shared/lib/syntax-highlight/rendering/enhance-markdown-code-blocks';
import { VM } from '@/shared/lib/view-models/vm';
import { renderMarkdown } from './render';

export class MarkdownVM extends VM<{
  text: string;
  baseUrl?: string;
  className?: string;
  italic?: boolean;
}> {
  readonly container = createRef<HTMLDivElement>();
  private highlighting?: AbortController;

  willMount() {
    reaction(
      () => ({
        text: this.payload.text,
        baseUrl: this.payload.baseUrl,
        theme: this.globals.stores.theme.syntaxTheme,
        container: this.container.current,
      }),
      ({ text, baseUrl, theme, container }) => {
        this.highlighting?.abort();
        this.highlighting = undefined;
        if (!container) return;

        container.replaceChildren(renderMarkdown(text, baseUrl));

        if (!container.querySelector('pre > code')) return;
        const controller = new AbortController();
        this.highlighting = controller;
        void enhanceMarkdownCodeBlocks(
          container,
          theme,
          controller.signal,
        ).catch(() => undefined);
      },
      { fireImmediately: true, signal: this.unmountSignal },
    );
  }

  willUnmount() {
    this.highlighting?.abort();
  }
}
