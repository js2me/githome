import { actionBound, computed, observable } from '@xmob/core';
import type { ElementEvent } from '@/shared/lib/solid/dom';
import { VM } from '@/shared/lib/view-models/vm';
export class RequestDescriptionVM extends VM {
  readonly maxHeight = 400;
  @observable
  accessor expanded = false;
  @observable
  accessor overflowing = false;
  private resize?: ResizeObserver;
  @computed
  get collapsed() {
    return this.overflowing && !this.expanded;
  }
  @actionBound
  attach(content: HTMLDivElement | null) {
    this.resize?.disconnect();
    this.resize = undefined;
    if (!content) return;
    this.measure(content);
    this.resize = new ResizeObserver(() => this.measure(content));
    this.resize.observe(content);
  }
  @actionBound
  private measure(content: HTMLDivElement) {
    this.overflowing = content.getBoundingClientRect().height > this.maxHeight;
    if (!this.overflowing) this.expanded = false;
  }
  @actionBound
  toggle() {
    this.expanded = !this.expanded;
  }
  @actionBound
  revealFocusedContent({
    currentTarget,
    target,
  }: ElementEvent<FocusEvent, HTMLDivElement>) {
    if (
      target instanceof Element &&
      this.collapsed &&
      target.getBoundingClientRect().bottom >
        currentTarget.getBoundingClientRect().bottom - 48
    ) {
      this.expanded = true;
      requestAnimationFrame(() => {
        if (document.activeElement === target) {
          target.scrollIntoView({
            block: 'nearest',
          });
        }
      });
    }
  }
}
