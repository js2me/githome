import { actionBound, observable } from 'mobx';
import type { KeyboardEvent, TouchEvent } from 'react';
import { createRef } from 'yummies/mobx';

const MOBILE_LAYOUT = '(max-width: 850px)';
const EDGE_WIDTH = 32;
const MIN_SWIPE_DISTANCE = 64;

export class MobileFilesPane {
  @observable accessor isOpen = false;
  readonly trigger = createRef<HTMLButtonElement>();
  private start: { id: number; x: number; y: number } | null = null;

  @actionBound
  open() {
    this.isOpen = true;
  }

  @actionBound
  close() {
    this.isOpen = false;
  }

  @actionBound
  dismiss() {
    this.close();
    this.trigger.current?.focus({ preventScroll: true });
  }

  readonly focusCloseButton = (button: HTMLButtonElement | null) => {
    button?.focus({ preventScroll: true });
  };

  readonly onKeyDown = (event: KeyboardEvent) => {
    if (
      event.key === 'Escape' &&
      !event.defaultPrevented &&
      this.isOpen &&
      window.matchMedia(MOBILE_LAYOUT).matches
    ) {
      this.dismiss();
    }
  };

  readonly onTouchStart = (event: TouchEvent) => {
    this.start = null;
    if (
      this.isOpen ||
      event.touches.length !== 1 ||
      !window.matchMedia(MOBILE_LAYOUT).matches
    ) {
      return;
    }
    const touch = event.touches[0];
    if (touch.clientX <= EDGE_WIDTH) {
      this.start = {
        id: touch.identifier,
        x: touch.clientX,
        y: touch.clientY,
      };
    }
  };

  readonly onTouchEnd = (event: TouchEvent) => {
    const origin = this.start;
    this.start = null;
    if (!origin || event.touches.length !== 0) return;

    const touch = event.changedTouches[0];
    if (!touch || touch.identifier !== origin.id) return;
    const dx = touch.clientX - origin.x;
    const dy = Math.abs(touch.clientY - origin.y);
    if (dx >= MIN_SWIPE_DISTANCE && dx > 1.5 * dy) this.open();
  };

  readonly onTouchCancel = () => {
    this.start = null;
  };
}
