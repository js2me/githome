import { actionBound, observableRef, reaction, runInAction } from 'mobx';
import type { MouseEvent, ReactNode } from 'react';
import type { NavigationEngine } from '@/shared/lib/code-navigation/core/engine';
import type {
  Definition,
  DefinitionRequest,
} from '@/shared/lib/code-navigation/core/types';
import { VM } from '@/shared/lib/view-models/vm';
import { symbolAt } from './pointer';

export interface NavigationSource {
  engine: NavigationEngine;
  href: (target: Definition) => string;
}
interface Sources {
  head?: NavigationSource;
  base?: NavigationSource;
}
interface NavigationPayload {
  scope: string;
  createSources: () => Sources;
  children: ReactNode;
}
export interface Preview {
  source: NavigationSource;
  x: number;
  y: number;
  choices?: Definition[];
  target?: Definition;
  content?: string;
  error?: boolean;
}

export class CodeNavigationVM extends VM<NavigationPayload> {
  private sources?: Sources;
  private pending?: AbortController;
  private hovered?: HTMLElement;
  private hoverColumn?: number;
  private hoverTimer?: number;
  private hoverController?: AbortController;
  private hoverResult?: Promise<Definition[]>;
  private history: Preview[] = [];
  @observableRef accessor current: Preview | undefined;
  get canGoBack() {
    return !!this.history.length;
  }

  willMount() {
    reaction(
      () => this.payload.scope,
      () => this.reset(),
      { signal: this.unmountSignal },
    );
    document.addEventListener(
      'pointerdown',
      (event) => {
        if (
          this.current &&
          !(event.target as Element).closest('[data-definition-preview]')
        )
          this.close();
      },
      { capture: true, signal: this.unmountSignal },
    );
    document.addEventListener(
      'keydown',
      (event) => {
        if (this.current && event.key === 'Escape') {
          event.stopPropagation();
          this.close();
        }
      },
      { capture: true, signal: this.unmountSignal },
    );
  }
  willUnmount() {
    this.reset();
  }
  private reset() {
    this.close();
    this.sources?.head?.engine.dispose();
    this.sources?.base?.engine.dispose();
    this.sources = undefined;
  }
  @actionBound clear() {
    if (!this.hovered) return;
    clearTimeout(this.hoverTimer);
    this.hoverController?.abort();
    this.hoverController = undefined;
    this.hoverResult = undefined;
    this.hovered.removeAttribute('data-nav-hover');
    CSS.highlights?.delete('navigation-symbol');
    this.hovered = undefined;
  }
  @actionBound close() {
    this.pending?.abort();
    this.current = undefined;
    this.history = [];
    this.clear();
  }
  @actionBound back() {
    this.pending?.abort();
    this.current = this.history.pop();
  }
  @actionBound select(choice: Definition) {
    if (this.current) void this.open(this.current, choice, true);
  }
  @actionBound handle(event: MouseEvent) {
    if (
      event.buttons ||
      event.shiftKey ||
      event.altKey ||
      event.metaKey ||
      event.ctrlKey ||
      !window.getSelection()?.isCollapsed
    )
      return this.clear();
    const hit = symbolAt(event);
    if (!hit) return this.clear();
    const same = this.hovered === hit.code && this.hoverColumn === hit.column;
    if (same && event.type !== 'click') return;
    if (!same) this.clear();
    this.sources ??= this.payload.createSources();
    const nested = hit.code.dataset.sourceLineCode !== undefined;
    const source = nested
      ? this.current?.source
      : hit.old
        ? this.sources.base
        : this.sources.head;
    if (!source?.engine.supports(hit.path)) return;
    const offset = Number(
      hit.code.closest<HTMLElement>('[data-nav-offset]')?.dataset.navOffset ??
        0,
    );
    const request = {
      path: hit.path,
      line: hit.line + offset,
      column: hit.column,
    };
    if (event.type === 'click') {
      const anchor =
        nested && this.current
          ? this.current
          : { source, x: event.clientX, y: event.clientY };
      const lookup = this.hoverResult;
      const controller = this.hoverController;
      this.hoverController = undefined;
      this.clear();
      void this.open(anchor, request, nested, lookup, controller);
      return;
    }
    this.hovered = hit.code;
    this.hoverColumn = hit.column;
    // Avoid fetching files while the pointer passes across a large patch.
    this.hoverTimer = window.setTimeout(() => {
      if (!hit.code.isConnected) return;
      const controller = new AbortController();
      this.hoverController = controller;
      this.hoverResult = source.engine.resolveDefinition(
        request,
        controller.signal,
      );
      void this.hoverResult.then(
        (choices) => {
          if (
            !choices.length ||
            controller.signal.aborted ||
            !hit.code.isConnected
          )
            return;
          hit.code.dataset.navHover = '';
          if (CSS.highlights)
            CSS.highlights.set('navigation-symbol', new Highlight(hit.range));
        },
        () => {
          if (!controller.signal.aborted) this.clear();
        },
      );
    }, 350);
  }
  private async open(
    anchor: Preview,
    request: DefinitionRequest | Definition,
    nested: boolean,
    lookup?: Promise<Definition[]>,
    controller?: AbortController,
  ) {
    this.pending?.abort();
    this.pending = controller ?? new AbortController();
    const { signal } = this.pending;
    const entry = { source: anchor.source, x: anchor.x, y: anchor.y };
    if (nested && this.current)
      this.history = [...this.history.slice(-15), this.current];
    else this.history = [];
    this.current = entry;
    const update = (state: Preview) => {
      if (!signal.aborted)
        runInAction(() => {
          this.current = state;
        });
    };
    try {
      const engine = entry.source.engine;
      const choices =
        'range' in request
          ? [request]
          : await (lookup ?? engine.resolveDefinition(request, signal));
      if (choices.length !== 1) return update({ ...entry, choices });
      const target = choices[0];
      const content = await engine.readFile(target.path, signal);
      if (content === null) return update({ ...entry, error: true });
      const line = target.range.start.line;
      update({
        ...entry,
        target,
        content: content
          .split(/\r?\n/)
          .slice(Math.max(0, line - 4), line + 100)
          .join('\n'),
      });
    } catch {
      update({ ...entry, error: true });
    }
  }
}
