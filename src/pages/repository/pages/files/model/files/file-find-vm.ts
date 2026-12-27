import { actionBound, compareShallow, observable, reaction } from '@xmob/core';
import { createRef } from 'yummies/mobx';
import { registerFindShortcutHandler } from '@/shared/lib/find-shortcut';
import type { FileSearchTarget } from '@/shared/lib/repository-files/selection';
import { VM } from '@/shared/lib/view-models/vm';
import {
  affectsSourceText,
  findTextMatches,
  indexFileText,
  scrollToMatch,
} from './file-find';

const allMatches = 'githome-file-find';
const currentMatch = 'githome-file-find-current';
const searchDelay = 120;
// Chromium revalidates the registered ranges when the active highlight changes.
const highlightBatchSize = 128;

interface FileFindPayload {
  content: () => HTMLDivElement | null;
  target: FileSearchTarget | null;
  isMarkdown: boolean;
  ready: boolean;
}

export class FileFindVM extends VM<FileFindPayload> {
  readonly input = createRef<HTMLInputElement>();
  readonly trigger = createRef<HTMLButtonElement>();

  @observable accessor isOpen = false;
  @observable accessor query = '';
  @observable accessor index = 0;
  @observable accessor matchCount = 0;
  @observable accessor isSearching = false;
  @observable private accessor startLine = 1;

  private results?: ReturnType<typeof findTextMatches>;
  private highlightedBatch = -1;
  private observer?: MutationObserver;
  private focusFrame = 0;
  private searchTimer?: number;
  private textIndex: ReturnType<typeof indexFileText> = null;

  private get root() {
    return this.isOpen && this.payload.ready ? this.payload.content() : null;
  }

  willMount() {
    registerFindShortcutHandler(this.open);
    const options = { fireImmediately: true, signal: this.unmountSignal };

    reaction(
      () => this.payload.target,
      (target) => {
        if (!target) return;
        this.query = target.query;
        this.startLine = this.payload.isMarkdown ? 1 : target.startLine;
        this.isOpen = true;
      },
      options,
    );

    reaction(
      () => [this.root, this.payload.isMarkdown] as const,
      ([root, isMarkdown]) => {
        this.observer?.disconnect();
        this.textIndex = null;
        if (root) {
          this.observer = new MutationObserver((mutations) => {
            if (!isMarkdown && !mutations.some(affectsSourceText)) return;
            this.textIndex = null;
            this.scheduleSearch();
          });
          this.observer.observe(root, {
            subtree: true,
            childList: true,
            characterData: true,
          });
        }
        this.scheduleSearch();
      },
      { ...options, equals: compareShallow },
    );

    reaction(() => [this.query, this.startLine] as const, this.scheduleSearch, {
      ...options,
      equals: compareShallow,
    });
  }

  didUnmount() {
    registerFindShortcutHandler(null);
    this.observer?.disconnect();
    cancelAnimationFrame(this.focusFrame);
    window.clearTimeout(this.searchTimer);
    CSS.highlights?.delete(allMatches);
    CSS.highlights?.delete(currentMatch);
  }

  @actionBound open() {
    if (
      document.querySelector('dialog:modal') ||
      !this.trigger.current?.getClientRects().length
    )
      return;
    this.isOpen = true;
    cancelAnimationFrame(this.focusFrame);
    this.focusFrame = requestAnimationFrame(() => {
      this.input.current?.focus({ preventScroll: true });
      this.input.current?.select();
    });
  }

  @actionBound close() {
    this.isOpen = false;
    cancelAnimationFrame(this.focusFrame);
    this.trigger.current?.focus({ preventScroll: true });
  }

  @actionBound toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  @actionBound setQuery(query: string) {
    this.startLine = 1;
    this.query = query;
  }

  @actionBound move(step: number) {
    if (this.isSearching) this.updateMatches(false);
    if (!this.matchCount) return;
    this.index = (this.index + step + this.matchCount) % this.matchCount;
    this.showCurrentMatch();
  }

  @actionBound private scheduleSearch() {
    window.clearTimeout(this.searchTimer);
    if (!this.root || !this.query.trim()) {
      this.updateMatches();
      return;
    }
    this.isSearching = true;
    this.searchTimer = window.setTimeout(this.updateMatches, searchDelay);
  }

  @actionBound private updateMatches(scroll = true) {
    window.clearTimeout(this.searchTimer);
    this.isSearching = false;
    const root = this.root;
    if (root && this.query.trim()) {
      this.textIndex ??= indexFileText(root, this.payload.isMarkdown);
    }
    this.results =
      root && this.textIndex && this.query.trim()
        ? findTextMatches(this.textIndex, this.query, this.startLine)
        : undefined;

    this.highlightedBatch = -1;
    this.matchCount = this.results?.count ?? 0;
    this.index = this.results?.initialIndex ?? 0;
    if (scroll || !this.matchCount) this.showCurrentMatch();
  }

  private showCurrentMatch() {
    const { results } = this;
    if (!results?.count) {
      CSS.highlights?.delete(allMatches);
      CSS.highlights?.delete(currentMatch);
      return;
    }
    const match = results.rangeAt(this.index);
    // Read the match geometry before changing the document's highlights.
    scrollToMatch(match);
    if (CSS.highlights) {
      const batch = Math.floor(this.index / highlightBatchSize);
      if (batch !== this.highlightedBatch) {
        this.highlightedBatch = batch;
        const start = batch * highlightBatchSize;
        const end = Math.min(start + highlightBatchSize, results.count);
        const highlight = new Highlight();
        for (let i = start; i < end; i++) highlight.add(results.rangeAt(i));
        CSS.highlights.set(allMatches, highlight);
      }
      const highlight = new Highlight(match);
      highlight.priority = 1;
      CSS.highlights.set(currentMatch, highlight);
    }
  }
}
