import { actionBound, computed, reaction } from '@xmob/core';
import type { GitDiffVM } from '../vm';

const editingTarget =
  'input, textarea, select, [role="textbox"], [role="combobox"], [role="menu"], [role="listbox"], .cm-editor, .monaco-editor';

export function pageStep(event: KeyboardEvent) {
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.repeat ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey
  )
    return;
  const key = event.code || event.key;
  if (['BracketLeft', 'KeyK', '[', 'k'].includes(key)) return -1;
  if (['BracketRight', 'KeyJ', ']', 'j'].includes(key)) return 1;
}

export class ReviewFilePager {
  constructor(private readonly diff: GitDiffVM) {}

  @computed get available() {
    return Boolean(
      this.diff.payload.onToggleSingleFile &&
        this.diff.payload.changes.length > 1,
    );
  }

  @computed get enabled() {
    return this.available && this.diff.payload.singleFile === true;
  }

  @computed get index() {
    const { activeFile, viewportLayout } = this.diff.payload;
    const key = activeFile?.get() ?? viewportLayout?.selectedFile;
    return Math.max(
      0,
      this.diff.visibleFiles.findIndex((file) => file.fileKey === key),
    );
  }

  @computed get current() {
    return this.enabled ? this.diff.visibleFiles[this.index] : undefined;
  }

  adjacent(step: -1 | 1) {
    return this.diff.visibleFiles[this.index + step];
  }

  @actionBound turn(step: -1 | 1) {
    const target = this.adjacent(step);
    if (target && this.enabled)
      this.diff.payload.onSelectPageFile?.(target.fileKey);
  }

  @actionBound toggle(fileKey?: string) {
    if (fileKey) this.diff.payload.onActiveFileChange?.(fileKey);
    this.diff.payload.onToggleSingleFile?.();
  }

  mount(signal: AbortSignal) {
    reaction(
      () => this.current,
      (file) => {
        if (!file) return;
        const { viewportLayout } = this.diff.payload;
        if (viewportLayout) viewportLayout.selectedFile = file.fileKey;
        file.content.leaveReviewedStack();
        file.viewport.reveal();
      },
      { signal, fireImmediately: true },
    );
    reaction(
      () => this.enabled,
      () => this.diff.invalidateSearch(),
      { signal },
    );
  }

  listen(list: HTMLElement, signal: AbortSignal) {
    if (!this.diff.payload.onToggleSingleFile) return;
    document.addEventListener(
      'keydown',
      (event) => {
        const step = pageStep(event);
        if (!step || !this.enabled || !this.adjacent(step)) return;
        if (
          event
            .composedPath()
            .some(
              (target) =>
                target instanceof HTMLElement &&
                (target.isContentEditable || target.matches(editingTarget)),
            ) ||
          document.querySelector(
            'dialog[open], [role="dialog"][aria-modal="true"], [role="menu"]:not([hidden]), .git-diff-find-bar',
          ) ||
          window.getSelection()?.isCollapsed === false
        )
          return;
        const bounds = list.getBoundingClientRect();
        if (bounds.bottom < 0 || bounds.top >= window.innerHeight) return;
        event.preventDefault();
        this.turn(step);
      },
      { signal },
    );
  }
}
