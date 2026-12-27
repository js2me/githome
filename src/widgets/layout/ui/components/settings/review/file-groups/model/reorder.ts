import { actionBound, observable, observableRef } from '@xmob/core';
import {
  type ChangeFileCategory,
  isCustomFileCategory,
  isPresetFileCategory,
} from '@/shared/lib/file-tree/change-file-category';
import {
  getFileGroupId,
  getReviewFileGroupLabel,
  reviewFileGroups,
} from '@/shared/lib/file-tree/grouping/preferences';
import { t } from '@/shared/lib/i18n';
import type { ElementEvent } from '@/shared/lib/solid/dom';

interface Drag {
  id: ChangeFileCategory;
  pointer: number;
  list: HTMLElement;
  scroll: HTMLElement | null;
  startY: number;
  y: number;
}
const scrollParent = (list: HTMLElement) => {
  for (let el = list.parentElement; el; el = el.parentElement) {
    if (/^(auto|scroll)$/.test(getComputedStyle(el).overflowY)) return el;
  }
  return null;
};
export class FileGroupReorder {
  @observable
  accessor dragging: ChangeFileCategory | null = null;
  @observable
  accessor before: ChangeFileCategory | null = null;
  @observableRef
  accessor announcement = '';
  private drag?: Drag;
  private frame = 0;
  @actionBound
  start(
    id: ChangeFileCategory,
    event: ElementEvent<PointerEvent, HTMLButtonElement>,
  ) {
    if (!event.isPrimary || event.button !== 0 || this.drag) return;
    const list = event.currentTarget.closest(
      'li[data-file-group]',
    )?.parentElement;
    if (!list) return;
    event.preventDefault();
    event.currentTarget.focus({
      preventScroll: true,
    });
    event.currentTarget.setPointerCapture(event.pointerId);
    this.drag = {
      id,
      pointer: event.pointerId,
      list,
      scroll: scrollParent(list),
      startY: event.clientY,
      y: event.clientY,
    };
  }
  @actionBound
  movePointer(event: ElementEvent<PointerEvent, HTMLButtonElement>) {
    const drag = this.drag;
    if (!drag || drag.pointer !== event.pointerId) return;
    drag.y = event.clientY;
    if (!this.dragging && Math.abs(drag.y - drag.startY) < 4) return;
    this.dragging = drag.id;
    this.updateTarget(drag);
    if (!this.frame) this.frame = requestAnimationFrame(this.tick);
  }
  private updateTarget(drag: Drag) {
    this.before = null;
    for (const node of drag.list.children) {
      if (!(node instanceof HTMLElement)) continue;
      const id = node.dataset.fileGroup;
      if (!isPresetFileCategory(id) && !isCustomFileCategory(id)) continue;
      const rect = node.getBoundingClientRect();
      if (drag.y < rect.top + rect.height / 2) {
        this.before = id;
        break;
      }
    }
  }
  @actionBound
  private tick() {
    this.frame = 0;
    const drag = this.drag;
    if (!drag?.scroll || !this.dragging) return;
    const { top, bottom } = drag.scroll.getBoundingClientRect();
    const edge = Math.min(42, (bottom - top) / 2);
    const step =
      drag.y < top + edge
        ? -Math.min(16, (top + edge - drag.y) / 2)
        : drag.y > bottom - edge
          ? Math.min(16, (drag.y - bottom + edge) / 2)
          : 0;
    if (step) {
      const previous = drag.scroll.scrollTop;
      drag.scroll.scrollTop += step;
      if (drag.scroll.scrollTop !== previous) {
        this.updateTarget(drag);
        this.frame = requestAnimationFrame(this.tick);
      }
    }
  }
  @actionBound
  drop(event: ElementEvent<PointerEvent, HTMLButtonElement>) {
    if (this.drag?.pointer !== event.pointerId) return;
    if (this.dragging) {
      this.drag.y = event.clientY;
      this.updateTarget(this.drag);
      reviewFileGroups.moveBefore(this.dragging, this.before);
      this.announce(this.dragging);
    }
    this.cancel();
  }
  @actionBound
  cancelPointer(event: ElementEvent<PointerEvent, HTMLButtonElement>) {
    if (this.drag?.pointer === event.pointerId) this.cancel();
  }
  @actionBound
  cancel() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.drag = undefined;
    this.dragging = null;
    this.before = null;
  }
  @actionBound
  keyDown(
    id: ChangeFileCategory,
    event: ElementEvent<KeyboardEvent, HTMLButtonElement>,
  ) {
    if (event.key === 'Escape' && this.drag) {
      event.preventDefault();
      this.cancel();
      return;
    }
    if (this.drag || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown'))
      return;
    event.preventDefault();
    const grip = event.currentTarget;
    reviewFileGroups.move(id, event.key === 'ArrowUp' ? -1 : 1);
    this.announce(id);
    requestAnimationFrame(() => {
      if (grip.isConnected) grip.focus();
    });
  }
  private announce(id: ChangeFileCategory) {
    const index = reviewFileGroups.items.findIndex(
      (group) => getFileGroupId(group) === id,
    );
    if (index < 0) return;
    this.announcement = t('settings.reviewFileGroupsPosition', {
      group: getReviewFileGroupLabel(id),
      position: index + 1,
    });
  }
}
