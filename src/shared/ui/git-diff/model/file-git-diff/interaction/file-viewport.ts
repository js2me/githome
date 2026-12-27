import { actionBound, observable } from '@xmob/core';
import { registerDiffFileReveal } from '@/shared/lib/diff/navigation/scroll-to-diff-file';
import type { DiffFileLayout } from '@/shared/lib/diff/review-session/layout';
import type { FileGitDiff } from '..';

const GRACE_MS = 150;
const EDITOR_SELECTOR =
  'textarea, [contenteditable="true"], [data-diff-note-editing]';

export class FileDiffViewport {
  @observable accessor near = false;
  @observable accessor measuredHeight = 0;
  @observable private accessor shown = false;
  private inRange = false;
  private pinUntil = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private stop?: () => void;
  private stopSize?: () => void;
  private article?: HTMLElement;
  private replacedAbove?: { height: number; scrollTop: number };
  private readonly layout: DiffFileLayout;

  constructor(private readonly file: FileGitDiff) {
    this.layout = file.parent.payload.viewportLayout?.file(file.fileKey) ?? {
      height: 0,
      scrollLeft: 0,
    };
    this.measuredHeight = this.layout.height;
  }

  get horizontalScroll() {
    return this.layout.scrollLeft;
  }

  set horizontalScroll(value: number) {
    this.layout.scrollLeft = value;
  }

  get hasShownBody() {
    return this.shown || !this.file.parent.deferFileBodies;
  }

  get showBody() {
    return this.near || !this.file.parent.deferFileBodies;
  }

  @actionBound attachArticle(article: HTMLElement | null) {
    this.detachVisibility();
    this.article = article ?? undefined;
    if (!article) return;
    const stopVisibility = this.file.parent.watchFileBody(
      article,
      this.updateVisibility,
    );
    const stopReveal = registerDiffFileReveal(article, (row) => {
      this.reveal();
      if (row) this.file.navigation.restoreRow(row);
    });
    this.stop = () => {
      stopVisibility?.();
      stopReveal();
    };
  }

  @actionBound attachCard(marker: HTMLDivElement | null) {
    this.stopSize?.();
    this.stopSize = undefined;
    if (!marker) return;
    const article = marker.closest('article');
    if (!article) return;
    this.shown = true;
    this.stopSize = this.file.parent.watchFileSize(
      article,
      this.rememberHeight,
    );
  }

  @actionBound attachBodyScroll(element: HTMLDivElement | null) {
    if (element && this.horizontalScroll) {
      element.scrollLeft = this.horizontalScroll;
      element.style.setProperty(
        '--diff-scroll-offset',
        `${element.scrollLeft}px`,
      );
    }
  }

  @actionBound private rememberHeight(height: number) {
    if (height <= 0) return;
    const previous = this.replacedAbove;
    this.replacedAbove = undefined;
    if (previous)
      this.file.parent.correctAboveViewport(
        previous.scrollTop,
        height - previous.height,
      );
    this.measuredHeight = height;
    this.layout.height = height;
  }

  @actionBound private updateVisibility(visible: boolean) {
    this.inRange = visible;
    if (visible) {
      clearTimeout(this.timer);
      this.mountNear();
    } else if (this.near) {
      this.scheduleEviction();
    }
  }

  private mountNear() {
    if (this.near) return;
    if (
      this.file.parent.deferFileBodies &&
      this.article &&
      this.article.getBoundingClientRect().bottom <= 0
    ) {
      this.replacedAbove = {
        height: this.article.offsetHeight,
        scrollTop: window.scrollY,
      };
    }
    this.near = true;
  }

  @actionBound reveal() {
    this.pinUntil = performance.now() + 500;
    this.replacedAbove = undefined;
    this.near = true;
    this.file.parent.prioritizeCollapsedExpand(this.file.content);
    if (!this.inRange) this.scheduleEviction();
  }

  private scheduleEviction() {
    clearTimeout(this.timer);
    this.timer = setTimeout(this.evict, GRACE_MS);
  }

  @actionBound private evict() {
    const article = this.article;
    if (this.inRange || !article) return;
    const selection = window.getSelection();
    if (
      this.pinUntil > performance.now() ||
      article.contains(document.activeElement) ||
      (selection &&
        !selection.isCollapsed &&
        article.contains(selection.anchorNode)) ||
      article.querySelector(EDITOR_SELECTOR) ||
      this.file.comments.isEditingComment ||
      this.file.rows.hasEditors ||
      this.file.images?.opened
    ) {
      this.scheduleEviction();
      return;
    }
    // The shared ResizeObserver already records the card's border-box size.
    // Don't force layout here after other cards have mounted or unmounted.
    if (!this.measuredHeight)
      this.rememberHeight(article.getBoundingClientRect().height);
    this.near = false;
  }

  private detachVisibility() {
    this.stop?.();
    this.stop = undefined;
    clearTimeout(this.timer);
    this.inRange = false;
  }

  dispose() {
    this.detachVisibility();
    this.stopSize?.();
    this.stopSize = undefined;
    this.article = undefined;
  }
}
