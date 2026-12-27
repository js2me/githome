import { actionBound, observable } from '@xmob/core';
import { createFileTreePanelRef } from '@/shared/lib/file-tree/track-file-tree-panel';
import type { ElementEvent } from '@/shared/lib/solid/dom';

const MAX_WIDTH = 520;
const MAX_AUTO_WIDTH = 425;
const PANE_GUTTER = 19; // Aside border and padding around the file tree.
const MAX_SHARE = 0.42;
const KEYBOARD_STEP = 16;
export class MrFilesPane {
  readonly attachPanel = createFileTreePanelRef();
  readonly minWidth = 400;
  @observable
  accessor width = this.minWidth;
  @observable
  accessor maxWidth = MAX_WIDTH;
  @observable
  accessor resizing = false;
  @observable
  accessor manualWidth = false;
  private sidebar: HTMLElement | null = null;
  private workspace: HTMLElement | null = null;
  private observer?: ResizeObserver;
  private naturalWidth: number | null = null;
  constructor(
    private readonly state: {
      filesPaneWidth: number | null;
    },
  ) {
    this.manualWidth = state.filesPaneWidth !== null;
  }
  get autoTreeWidthLimit() {
    return MAX_AUTO_WIDTH - PANE_GUTTER;
  }
  private drag?: {
    pointerId: number;
    startX: number;
    startWidth: number;
    direction: number;
  };
  @actionBound
  attach(handle: HTMLDivElement | null) {
    this.observer?.disconnect();
    this.observer = undefined;
    this.workspace?.style.removeProperty('--mr-tree-custom-width');
    this.sidebar = handle?.parentElement ?? null;
    this.workspace = this.sidebar?.parentElement ?? null;
    this.drag = undefined;
    this.resizing = false;
    if (!this.sidebar || !this.workspace) return;
    const width = this.state.filesPaneWidth ?? this.naturalWidth;
    if (width !== null) this.applyWidth(width);
    this.measure();
    this.observer = new ResizeObserver(this.measure);
    this.observer.observe(this.sidebar);
    this.observer.observe(this.workspace);
  }
  @actionBound
  private measure() {
    if (!this.sidebar || !this.workspace) return;
    this.width = Math.round(this.sidebar.getBoundingClientRect().width);
    this.maxWidth = Math.max(
      this.minWidth,
      Math.min(MAX_WIDTH, Math.floor(this.workspace.clientWidth * MAX_SHARE)),
    );
  }
  private applyWidth(width: number) {
    this.workspace?.style.setProperty(
      '--mr-tree-custom-width',
      `clamp(${this.minWidth}px, ${width}px, min(${MAX_WIDTH}px, ${MAX_SHARE * 100}%))`,
    );
  }
  @actionBound
  setNaturalWidth(treeWidth: number) {
    this.naturalWidth = Math.min(MAX_AUTO_WIDTH, treeWidth + PANE_GUTTER);
    if (this.state.filesPaneWidth === null) this.applyWidth(this.naturalWidth);
  }
  @actionBound
  private resize(width: number) {
    const next = Math.min(
      this.maxWidth,
      Math.max(this.minWidth, Math.round(width)),
    );
    if (next === this.width) return;
    this.width = next;
    this.state.filesPaneWidth = next;
    this.manualWidth = true;
    this.applyWidth(next);
  }
  @actionBound
  startDrag(event: ElementEvent<PointerEvent, HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || this.drag) return;
    event.preventDefault();
    this.measure();
    this.drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: this.width,
      direction:
        getComputedStyle(event.currentTarget).direction === 'rtl' ? -1 : 1,
    };
    event.currentTarget.focus({
      preventScroll: true,
    });
    event.currentTarget.setPointerCapture(event.pointerId);
    this.resizing = true;
  }
  @actionBound
  moveDrag(event: ElementEvent<PointerEvent, HTMLDivElement>) {
    const drag = this.drag;
    if (drag?.pointerId !== event.pointerId) return;
    this.resize(
      drag.startWidth + (event.clientX - drag.startX) * drag.direction,
    );
  }
  @actionBound
  endDrag(event: ElementEvent<PointerEvent, HTMLDivElement>) {
    if (this.drag?.pointerId !== event.pointerId) return;
    this.drag = undefined;
    this.resizing = false;
  }
  @actionBound
  resizeWithKeyboard(event: ElementEvent<KeyboardEvent, HTMLDivElement>) {
    const direction =
      getComputedStyle(event.currentTarget).direction === 'rtl' ? -1 : 1;
    const width = {
      ArrowLeft: this.width - KEYBOARD_STEP * direction,
      ArrowRight: this.width + KEYBOARD_STEP * direction,
      Home: this.minWidth,
      End: this.maxWidth,
    }[event.key];
    if (typeof width !== 'number') return;
    event.preventDefault();
    this.resize(width);
  }
}
