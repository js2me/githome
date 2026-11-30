import { actionBound, observable, runInAction } from 'mobx';
import type { ReactNode } from 'react';
import { createRef } from 'yummies/mobx';
import {
  collectDiffSearchMatchesAsync,
  type DiffSearchFileEntry,
  type DiffSearchMatch,
  isDiffFileHeaderRowId,
} from '@/shared/lib/diff/diff-search';
import { revealDiffFile } from '@/shared/lib/diff/navigation/scroll-to-diff-file';
import { registerFindShortcutHandler } from '@/shared/lib/find-shortcut';
import { VM } from '@/shared/lib/view-models/vm';
import { DiffSearchHighlightStore } from './search-highlights';

export class DiffSearchVM extends VM<{
  children: ReactNode;
}> {
  @observable accessor query = '';
  @observable accessor activeIndex = 0;
  @observable accessor matchCount = 0;
  @observable accessor isOpen = false;

  readonly highlights = new DiffSearchHighlightStore();
  readonly inputRef = createRef<HTMLInputElement>();
  private filesOwner?: object;
  private readonly files = new Map<string, DiffSearchFileEntry>();
  private readonly scrollHandlers = new Map<string, (rowId: string) => void>();
  private matches: DiffSearchMatch[] = [];
  private controller?: AbortController;
  private searchFrame = 0;
  private focusFrame = 0;
  private scrollFrame = 0;
  private pendingFirstMatch = false;

  willMount() {
    registerFindShortcutHandler(this.open);
    document.addEventListener('keydown', this.handleKeyDown, {
      capture: true,
      signal: this.unmountSignal,
    });
  }

  didUnmount() {
    registerFindShortcutHandler(null);
    this.controller?.abort();
    cancelAnimationFrame(this.searchFrame);
    cancelAnimationFrame(this.focusFrame);
    cancelAnimationFrame(this.scrollFrame);
  }

  private readonly handleKeyDown = (event: KeyboardEvent) => {
    if (
      !this.isOpen ||
      (event.key !== 'Escape' && event.key !== 'F3') ||
      document.querySelector('dialog:modal')
    )
      return;
    event.preventDefault();
    if (event.key === 'Escape') this.onClose();
    else if (event.shiftKey) this.onPrevious();
    else this.onNext();
  };

  @actionBound open() {
    this.isOpen = true;
    cancelAnimationFrame(this.focusFrame);
    this.focusFrame = requestAnimationFrame(() => {
      const input = this.inputRef.current;
      input?.focus({ preventScroll: true });
      input?.select();
    });
  }

  @actionBound onClose() {
    this.isOpen = false;
    this.setQuery('');
    this.inputRef.current?.blur();
  }

  @actionBound setQuery(query: string) {
    this.query = query;
    this.activeIndex = 0;
    this.pendingFirstMatch = Boolean(query.trim());
    this.scheduleSearch();
  }

  @actionBound registerFiles(
    owner: object,
    files: Iterable<
      readonly [string, DiffSearchFileEntry, (rowId: string) => void]
    >,
  ) {
    this.filesOwner = owner;
    this.files.clear();
    this.scrollHandlers.clear();
    for (const [key, entry, handler] of files) {
      this.files.set(key, entry);
      this.scrollHandlers.set(key, handler);
    }
    this.invalidateFiles();
  }

  @actionBound unregisterFiles(owner: object) {
    if (this.filesOwner !== owner) return;
    this.filesOwner = undefined;
    this.files.clear();
    this.scrollHandlers.clear();
    this.invalidateFiles();
  }

  @actionBound invalidateFiles() {
    if (this.query.trim()) this.scheduleSearch();
  }

  private scheduleSearch() {
    this.controller?.abort();
    cancelAnimationFrame(this.searchFrame);
    this.matches = [];
    this.matchCount = 0;
    this.highlights.clear();
    if (this.query.trim())
      this.searchFrame = requestAnimationFrame(() => {
        void this.search();
      });
  }

  private async search() {
    const controller = new AbortController();
    this.controller = controller;
    try {
      await collectDiffSearchMatchesAsync(this.files, this.query, {
        signal: controller.signal,
        onProgress: (matches, rowIds) =>
          runInAction(() => {
            this.matches = matches;
            this.matchCount = matches.length;
            this.highlights.updateHighlightsForRows(
              matches,
              matches[this.activeIndex] ?? null,
              rowIds,
            );
            if (this.pendingFirstMatch && matches[0]) {
              this.pendingFirstMatch = false;
              this.scrollTo(matches[0]);
            }
          }),
      });
      if (!controller.signal.aborted && this.activeIndex >= this.matchCount)
        this.goTo(0);
    } catch (error) {
      if (!controller.signal.aborted) throw error;
    }
  }

  private scrollTo(match: DiffSearchMatch) {
    cancelAnimationFrame(this.scrollFrame);
    revealDiffFile(match.fileKey)?.scrollIntoView({ block: 'nearest' });
    if (!isDiffFileHeaderRowId(match.rowId)) {
      this.scrollFrame = requestAnimationFrame(() =>
        this.scrollHandlers.get(match.fileKey)?.(match.rowId),
      );
    }
  }

  @actionBound private goTo(index: number) {
    const previous = this.matches[this.activeIndex] ?? null;
    this.activeIndex = this.matchCount
      ? (index + this.matchCount) % this.matchCount
      : 0;
    const match = this.matches[this.activeIndex];
    if (!match) return;
    this.highlights.updateActiveMatch(this.matches, previous, match);
    this.scrollTo(match);
  }

  @actionBound onNext() {
    this.goTo(this.activeIndex + 1);
  }
  @actionBound onPrevious() {
    this.goTo(this.activeIndex - 1);
  }
}
