import { actionBound, observable } from 'mobx';
import type { KeyboardEvent, TouchEvent } from 'react';
import { createRef } from 'yummies/mobx';

const MOBILE_LAYOUT = '(max-width: 850px)';
// Leave room to start past Android's system Back gesture area.
const EDGE_WIDTH = 64;
const GESTURE_SLOP = 6;
const MIN_SWIPE_DISTANCE = 64;

export class MobileFilesPane {
  @observable accessor isOpen = false;
  readonly trigger = createRef<HTMLButtonElement>();
  private workspace: HTMLDivElement | null = null;
  private start: { id: number; x: number; y: number; claimed: boolean } | null =
    null;

  attach(workspace: HTMLDivElement | null) {
    if (this.workspace === workspace) return;
    this.workspace?.removeEventListener('touchmove', this.onTouchMove);
    this.start = null;
    this.workspace = workspace;
    // React's touchmove listener is passive and cannot stop native panning.
    workspace?.addEventListener('touchmove', this.onTouchMove, {
      passive: false,
    });
  }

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
        claimed: false,
      };
    }
  };

  private readonly onTouchMove = (event: globalThis.TouchEvent) => {
    const origin = this.start;
    if (!origin) return;

    const touch = event.touches[0];
    if (
      this.isOpen ||
      event.touches.length !== 1 ||
      touch.identifier !== origin.id ||
      !event.cancelable
    ) {
      this.start = null;
      return;
    }
    if (!origin.claimed) {
      const dx = touch.clientX - origin.x;
      const dy = Math.abs(touch.clientY - origin.y);
      if (Math.max(Math.abs(dx), dy) < GESTURE_SLOP) return;
      if (dx <= 1.5 * dy) {
        this.start = null;
        return;
      }
      origin.claimed = true;
    }
    event.preventDefault();
  };

  readonly onTouchEnd = (event: TouchEvent) => {
    const origin = this.start;
    this.start = null;
    if (!origin?.claimed || event.touches.length !== 0) return;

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
