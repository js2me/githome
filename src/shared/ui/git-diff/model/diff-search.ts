import { actionBound, computed, observable, runInAction } from '@xmob/core';
import type { JSX } from 'solid-js';
import { createRef } from 'yummies/mobx';
import {
  collectDiffSearchMatchesAsync,
  type DiffSearchFileEntry,
  type DiffSearchMatch,
} from '@/shared/lib/diff/diff-search';
import { revealDiffFile } from '@/shared/lib/diff/navigation/scroll-to-diff-file';
import { registerFindShortcutHandler } from '@/shared/lib/find-shortcut';
import { VM } from '@/shared/lib/view-models/vm';
import { DiffSearchHighlightStore } from './search-highlights';

const INITIAL_JUMP_DELAY_MS = 200;
type SearchDirection = -1 | 1;
type ScrollToMatch = (rowId: string, signal: AbortSignal) => void;
export class DiffSearchVM extends VM<{
  children: JSX.Element;
  inlineOnTouch?: boolean;
}> {
  @observable
  accessor query = '';
  @observable
  accessor activeIndex = 0;
  @observable
  accessor matchCount = 0;
  @observable
  accessor isOpen = false;
  @observable
  accessor isSearching = false;
  @computed
  get hasQuery() {
    return Boolean(this.query);
  }
  readonly highlights = new DiffSearchHighlightStore();
  readonly inputRef = createRef<HTMLInputElement>();
  private filesOwner?: object;
  private readonly files = new Map<string, DiffSearchFileEntry>();
  private readonly scrollHandlers = new Map<string, ScrollToMatch>();
  private matches: DiffSearchMatch[] = [];
  private searchController?: AbortController;
  private needsRefresh = false;
  private searchFrame = 0;
  private scrollController?: AbortController;
  private jumpTimer?: ReturnType<typeof setTimeout>;
  private initialJump?: {
    ready: boolean;
    direction: SearchDirection;
  };
  willMount() {
    registerFindShortcutHandler(this.open);
    document.addEventListener('keydown', this.handleKeyDown, {
      capture: true,
      signal: this.unmountSignal,
    });
  }
  didUnmount() {
    registerFindShortcutHandler(null);
    this.cancelSearch();
    this.clearInitialJump();
    this.scrollController?.abort();
  }
  private readonly handleKeyDown = (event: KeyboardEvent) => {
    if (
      (!this.isOpen &&
        !this.query &&
        document.activeElement !== this.inputRef.current) ||
      (event.key !== 'Escape' && event.key !== 'F3') ||
      document.querySelector('dialog:modal')
    )
      return;
    event.preventDefault();
    if (event.key === 'Escape') this.onClose();
    else if (event.shiftKey) this.onPrevious();
    else this.onNext();
  };
  @actionBound
  open() {
    this.isOpen = true;
    // Touch browsers can require focus within the original tap to show the keyboard.
    if (this.inputRef.current?.getClientRects().length) this.focusInput();
    // The desktop field mounts at the end of the action. Focus it before
    // the next keyboard event, even when the next animation frame is late.
    else queueMicrotask(this.focusInput);
  }
  private readonly focusInput = () => {
    if (!this.isOpen || this.unmountSignal.aborted) return;
    const input = this.inputRef.current;
    input?.focus({
      preventScroll: true,
    });
    input?.select();
  };
  @actionBound
  onClose() {
    this.isOpen = false;
    this.setQuery('');
    this.inputRef.current?.blur();
  }
  @actionBound
  setQuery(query: string) {
    const previous = this.query.trim();
    const next = query.trim();
    this.query = query;
    if (previous === next) return;
    this.cancelSearch();
    this.clearInitialJump();
    this.scrollController?.abort();
    this.matches = [];
    this.activeIndex = 0;
    this.matchCount = 0;
    // replaceMatches diffs the previous ranges. Clearing here would redraw
    // every matching row twice for each new character.
    if (!next) {
      this.highlights.clear();
      this.isSearching = false;
      return;
    }
    this.initialJump = {
      ready: false,
      direction: 1,
    };
    this.jumpTimer = setTimeout(this.allowInitialJump, INITIAL_JUMP_DELAY_MS);
    this.scheduleSearch();
  }
  @actionBound
  registerFiles(
    owner: object,
    files: Iterable<readonly [string, DiffSearchFileEntry, ScrollToMatch]>,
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
  @actionBound
  unregisterFiles(owner: object) {
    if (this.filesOwner !== owner) return;
    this.filesOwner = undefined;
    this.files.clear();
    this.scrollHandlers.clear();
    this.scrollController?.abort();
    this.invalidateFiles();
  }
  @actionBound
  invalidateFiles() {
    if (this.query.trim()) this.scheduleSearch();
  }
  private scheduleSearch() {
    this.isSearching = true;
    if (this.searchController) {
      this.needsRefresh = true;
      return;
    }
    if (this.searchFrame) return;
    this.searchFrame = requestAnimationFrame(() => {
      this.searchFrame = 0;
      void this.search();
    });
  }
  private cancelSearch() {
    cancelAnimationFrame(this.searchFrame);
    this.searchFrame = 0;
    this.searchController?.abort();
    this.searchController = undefined;
    this.needsRefresh = false;
  }
  private async search() {
    const controller = new AbortController();
    this.searchController = controller;
    try {
      const matches = await collectDiffSearchMatchesAsync(
        new Map(this.files),
        this.query,
        {
          signal: controller.signal,
        },
      );
      if (controller.signal.aborted) return;
      runInAction(() => {
        this.searchController = undefined;
        if (this.needsRefresh) {
          // Finish the current pass and coalesce any changes into one retry.
          this.needsRefresh = false;
          this.scheduleSearch();
          return;
        }
        this.publishResults(matches);
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      this.searchController = undefined;
      runInAction(() => {
        if (!this.matches.length) this.highlights.clear();
        this.isSearching = false;
      });
      throw error;
    }
  }
  private publishResults(matches: DiffSearchMatch[]) {
    const previous = this.matches[this.activeIndex];
    const sameMatch = previous
      ? matches.findIndex(
          ({ fileKey, rowId, start, end }) =>
            fileKey === previous.fileKey &&
            rowId === previous.rowId &&
            start === previous.start &&
            end === previous.end,
        )
      : -1;
    this.matches = matches;
    this.activeIndex =
      sameMatch >= 0
        ? sameMatch
        : Math.max(0, Math.min(this.activeIndex, matches.length - 1));
    this.matchCount = matches.length;
    this.isSearching = false;
    this.highlights.replaceMatches(matches, matches[this.activeIndex] ?? null);
    if (!matches.length) this.clearInitialJump();
    else this.tryInitialJump();
  }
  @actionBound
  private allowInitialJump() {
    if (!this.initialJump) return;
    this.initialJump.ready = true;
    this.tryInitialJump();
  }
  private clearInitialJump() {
    clearTimeout(this.jumpTimer);
    this.jumpTimer = undefined;
    this.initialJump = undefined;
  }
  private tryInitialJump() {
    if (!this.initialJump?.ready || !this.matchCount) return;
    const { direction } = this.initialJump;
    this.clearInitialJump();
    this.goTo(direction === 1 ? 0 : this.matchCount - 1);
  }
  private scrollTo(match: DiffSearchMatch) {
    this.scrollController?.abort();
    const controller = new AbortController();
    this.scrollController = controller;
    revealDiffFile(match.fileKey);
    this.scrollHandlers.get(match.fileKey)?.(match.rowId, controller.signal);
  }
  @actionBound
  private goTo(index: number) {
    const previous = this.matches[this.activeIndex] ?? null;
    this.activeIndex = this.matchCount
      ? (index + this.matchCount) % this.matchCount
      : 0;
    const match = this.matches[this.activeIndex];
    if (!match) return;
    this.highlights.updateActiveMatch(previous, match);
    this.scrollTo(match);
  }
  private navigate(direction: SearchDirection) {
    if (this.initialJump) {
      this.initialJump.direction = direction;
      clearTimeout(this.jumpTimer);
      this.allowInitialJump();
    } else {
      this.goTo(this.activeIndex + direction);
    }
  }
  @actionBound
  onNext() {
    this.navigate(1);
  }
  @actionBound
  onPrevious() {
    this.navigate(-1);
  }
}
