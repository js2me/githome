import {
  actionBound,
  observable,
  observableRef,
  reaction,
  runInAction,
} from '@xmob/core';
import type { JSX } from 'solid-js';
import type { NavigationEngine } from '@/shared/lib/code-navigation/core/engine';
import type {
  CodeReference,
  Definition,
  DefinitionRequest,
  ReferenceLens,
  ReferenceResult,
} from '@/shared/lib/code-navigation/core/types';
import { isOnline } from '@/shared/lib/query/connectivity';
import type { ElementEvent } from '@/shared/lib/solid/dom';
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
  children: JSX.Element;
}
export type PreviewView = 'definition' | 'references' | 'usage';
export interface Preview {
  source: NavigationSource;
  x: number;
  y: number;
  choices?: Definition[];
  target?: Definition;
  content?: string;
  error?: boolean;
  view: PreviewView;
  referenceResult?: ReferenceResult | 'loading' | 'error' | 'unsupported';
}
export class CodeNavigationVM extends VM<NavigationPayload> {
  private sources?: Sources;
  private pending?: AbortController;
  private referencesPending?: AbortController;
  private lensRequests = new Set<string>();
  private lenses = observable.map<
    string,
    ReferenceLens[] | 'loading' | 'error'
  >(undefined, {
    deep: false,
  });
  private hovered?: HTMLElement;
  private hoverColumn?: number;
  private hoverTimer?: number;
  private hoverController?: AbortController;
  private hoverResult?: Promise<Definition[]>;
  private readonly history = observable.array<Preview>([], { deep: false });
  @observableRef
  accessor current: Preview | undefined;
  get canGoBack() {
    return !!this.history.length;
  }
  willMount() {
    // Revision indexes require a remote tree and file contents. Keep the
    // diff mounted when the network changes so inline editors stay intact.
    reaction(
      isOnline,
      (online) => {
        if (!online) this.reset();
      },
      { signal: this.unmountSignal },
    );
    reaction(
      () => this.payload.scope,
      () => this.reset(),
      {
        signal: this.unmountSignal,
      },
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
      {
        capture: true,
        signal: this.unmountSignal,
      },
    );
    document.addEventListener(
      'keydown',
      (event) => {
        if (this.current && event.key === 'Escape') {
          event.stopPropagation();
          this.close();
        }
      },
      {
        capture: true,
        signal: this.unmountSignal,
      },
    );
  }
  willUnmount() {
    this.reset();
  }
  @actionBound
  private reset() {
    this.close();
    this.lensRequests.clear();
    this.lenses.clear();
    this.sources?.head?.engine.dispose();
    this.sources?.base?.engine.dispose();
    this.sources = undefined;
  }
  clearHoverFor(element: HTMLElement) {
    if (this.hovered === element) this.clear();
  }
  @actionBound
  clear() {
    if (!this.hovered) return;
    clearTimeout(this.hoverTimer);
    this.hoverController?.abort();
    this.hoverController = undefined;
    this.hoverResult = undefined;
    this.hovered.removeAttribute('data-nav-hover');
    CSS.highlights?.delete('navigation-symbol');
    this.hovered = undefined;
  }
  @actionBound
  close() {
    this.pending?.abort();
    this.referencesPending?.abort();
    this.current = undefined;
    this.history.clear();
    this.clear();
  }
  @actionBound
  back() {
    this.pending?.abort();
    this.referencesPending?.abort();
    this.current = this.history.pop();
    const result = this.current?.referenceResult;
    if (
      this.current?.view === 'references' &&
      (result === 'loading' || (typeof result === 'object' && !result.complete))
    )
      void this.loadReferences();
  }
  @actionBound
  select(choice: Definition) {
    if (this.current) void this.open(this.current, choice, true);
  }
  mayHaveReferenceLens(text: string, old: boolean) {
    return this.sourceFor(old)?.engine.mayHaveReferenceLens(text) ?? false;
  }
  lensesFor(path: string, old: boolean, line: number) {
    const state = this.lenses.get(this.lensKey(path, old));
    return typeof state === 'string'
      ? state
      : state?.filter((item) => item.line === line);
  }
  private lensKey(path: string, old: boolean) {
    return JSON.stringify([this.payload.scope, old, path]);
  }
  @actionBound
  async loadLenses(path: string, old: boolean) {
    const source = this.sourceFor(old);
    const key = this.lensKey(path, old);
    if (!source?.engine.supports(path) || this.lensRequests.has(key)) return;
    this.lensRequests.add(key);
    this.lenses.set(key, 'loading');
    const update = (state: ReferenceLens[] | 'error') => {
      if (
        !this.unmountSignal.aborted &&
        source === (old ? this.sources?.base : this.sources?.head) &&
        key === this.lensKey(path, old)
      )
        runInAction(() => this.lenses.set(key, state));
    };
    try {
      const lenses = await source.engine.listReferenceLenses(
        path,
        this.unmountSignal,
        update,
      );
      update(lenses);
    } catch {
      if (source !== (old ? this.sources?.base : this.sources?.head)) return;
      this.lensRequests.delete(key);
      update('error');
    }
  }
  private sourceFor(old: boolean) {
    if (!isOnline()) return;
    this.sources ??= this.payload.createSources();
    return old ? this.sources.base : this.sources.head;
  }
  @actionBound
  openLens(
    event: ElementEvent<MouseEvent, Element>,
    lens: ReferenceLens,
    old: boolean,
  ) {
    event.stopPropagation();
    const source = this.sourceFor(old);
    if (!source) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const nested =
      event.currentTarget.closest('[data-definition-preview]') !== null;
    const anchor =
      nested && this.current
        ? this.current
        : {
            source,
            x: rect.left,
            y: rect.bottom,
          };
    void this.open(anchor, lens.definition, nested, {
      view: 'references',
    });
  }
  isBasePreview(entry: Preview) {
    return entry.source === this.sources?.base;
  }
  @actionBound
  selectReference(reference: CodeReference) {
    if (this.current)
      void this.open(this.current, reference, true, {
        view: 'usage',
      });
  }
  @actionBound
  selectView(view: Exclude<PreviewView, 'usage'>) {
    if (!this.current?.target) return;
    this.current = {
      ...this.current,
      view,
    };
    if (
      view === 'references' &&
      (!this.current.referenceResult ||
        (this.current.referenceResult === 'loading' &&
          this.referencesPending?.signal.aborted) ||
        this.current.referenceResult === 'error')
    )
      void this.loadReferences();
  }
  private async loadReferences() {
    const entry = this.current;
    if (!entry?.target) return;
    this.referencesPending?.abort();
    this.referencesPending = new AbortController();
    const { signal } = this.referencesPending;
    if (typeof entry.referenceResult !== 'object')
      this.current = {
        ...entry,
        referenceResult: 'loading',
      };
    const update = (referenceResult: Preview['referenceResult']) => {
      if (signal.aborted || this.current?.target !== entry.target) return;
      runInAction(() => {
        if (this.current)
          this.current = {
            ...this.current,
            referenceResult,
          };
      });
    };
    try {
      const target = entry.target;
      const result = await entry.source.engine.findReferences(
        {
          path: target.path,
          ...target.range.start,
        },
        signal,
        update,
      );
      update(result ?? 'unsupported');
    } catch {
      update('error');
    }
  }
  @actionBound
  handle(event: ElementEvent<MouseEvent, Element>) {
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
    const nested = hit.code.dataset.sourceLineCode !== undefined;
    const source = nested ? this.current?.source : this.sourceFor(hit.old);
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
          : {
              source,
              x: event.clientX,
              y: event.clientY,
            };
      const lookup = this.hoverResult;
      const controller = this.hoverController;
      this.hoverController = undefined;
      this.clear();
      void this.open(anchor, request, nested, {
        lookup,
        controller,
      });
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
    anchor: Pick<Preview, 'source' | 'x' | 'y'>,
    request: DefinitionRequest | Definition,
    nested: boolean,
    options: {
      lookup?: Promise<Definition[]>;
      controller?: AbortController;
      view?: PreviewView;
    } = {},
  ) {
    this.pending?.abort();
    this.referencesPending?.abort();
    this.pending = options.controller ?? new AbortController();
    const { signal } = this.pending;
    const entry = {
      source: anchor.source,
      x: anchor.x,
      y: anchor.y,
      view: options.view ?? 'definition',
    } satisfies Preview;
    if (nested && this.current)
      this.history.replace([...this.history.slice(-15), this.current]);
    else this.history.clear();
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
          : await (options.lookup ?? engine.resolveDefinition(request, signal));
      if (choices.length !== 1)
        return update({
          ...entry,
          choices,
        });
      const target = choices[0];
      const content = await engine.readFile(target.path, signal);
      if (content === null)
        return update({
          ...entry,
          error: true,
        });
      const line = target.range.start.line;
      update({
        ...entry,
        target,
        content: content
          .split(/\r?\n/)
          .slice(Math.max(0, line - 4), line + 100)
          .join('\n'),
      });
      if (entry.view === 'references' && !signal.aborted)
        this.selectView('references');
    } catch {
      update({
        ...entry,
        error: true,
      });
    }
  }
}
