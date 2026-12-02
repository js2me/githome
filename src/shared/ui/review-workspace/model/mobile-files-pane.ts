import { actionBound, observable } from 'mobx';
import type { KeyboardEvent, TouchEvent } from 'react';
import { createRef } from 'yummies/mobx';

const MOBILE_LAYOUT =
  '(max-width: 850px), (orientation: landscape) and (max-height: 480px) and (pointer: coarse)';
// Leave room to start past Android's system Back gesture area.
const EDGE_WIDTH = 96;
const GESTURE_SLOP = 6;
const SETTLE_FRACTION = 0.35;
const MAX_OPEN_DISTANCE = 72;
const FLICK_DISTANCE = 28;
const FLICK_VELOCITY = 0.35; // CSS px/ms
const FLICK_TIMEOUT = 100;

type Drag = {
  sidebar: HTMLElement;
  width: number;
  initialOffset: number;
  lastX: number;
  lastTime: number;
  velocity: number;
};

export class MobileFilesPane {
  @observable accessor isOpen = false;
  readonly trigger = createRef<HTMLButtonElement>();
  private workspace: HTMLDivElement | null = null;
  private start: {
    id: number;
    x: number;
    y: number;
    direction: 1 | -1;
    time: number;
    drag?: Drag;
  } | null = null;

  attach(workspace: HTMLDivElement | null) {
    if (this.workspace === workspace) return;
    this.workspace?.removeEventListener('touchmove', this.onTouchMove);
    this.onTouchCancel();
    this.workspace = workspace;
    // React's touchmove listener is passive and cannot stop native panning.
    workspace?.addEventListener('touchmove', this.onTouchMove, {
      passive: false,
    });
  }

  @actionBound
  open() {
    this.onTouchCancel();
    this.isOpen = true;
  }

  @actionBound
  close() {
    this.onTouchCancel();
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
    this.onTouchCancel();
    if (
      event.touches.length !== 1 ||
      !window.matchMedia(MOBILE_LAYOUT).matches
    ) {
      return;
    }
    const touch = event.touches[0];
    const workspaceLeft = this.workspace?.getBoundingClientRect().left ?? 0;
    if (!this.isOpen && touch.clientX > workspaceLeft + EDGE_WIDTH) return;
    this.start = {
      id: touch.identifier,
      x: touch.clientX,
      y: touch.clientY,
      direction: this.isOpen ? -1 : 1,
      time: event.timeStamp,
    };
  };

  private readonly onTouchMove = (event: globalThis.TouchEvent) => {
    const origin = this.start;
    if (!origin) return;

    const touch = event.touches[0];
    if (
      event.touches.length !== 1 ||
      touch.identifier !== origin.id ||
      !event.cancelable
    ) {
      this.onTouchCancel();
      return;
    }

    const dx = touch.clientX - origin.x;
    if (!origin.drag) {
      const dy = Math.abs(touch.clientY - origin.y);
      if (Math.max(Math.abs(dx), dy) < GESTURE_SLOP) return;
      const directionBias = origin.direction === 1 ? 1.2 : 1.5;
      if (origin.direction * dx <= directionBias * dy) {
        this.onTouchCancel();
        return;
      }
      const panel =
        this.workspace?.querySelector<HTMLElement>('#mr-files-pane');
      const sidebar = panel?.parentElement;
      if (!sidebar || !panel) return;
      const { left, width } = panel.getBoundingClientRect();
      if (!width) return;
      origin.drag = {
        sidebar,
        width,
        initialOffset: left,
        lastX: origin.x,
        lastTime: origin.time,
        velocity: 0,
      };
    }

    event.preventDefault();
    const drag = origin.drag;
    const offset = Math.max(-drag.width, Math.min(0, drag.initialOffset + dx));
    const dt = event.timeStamp - drag.lastTime;
    if (dt > 0) {
      drag.velocity = (touch.clientX - drag.lastX) / dt;
      drag.lastX = touch.clientX;
      drag.lastTime = event.timeStamp;
    }
    drag.sidebar.style.setProperty('--mr-files-offset', `${offset}px`);
    drag.sidebar.style.setProperty(
      '--mr-files-progress',
      String(1 + offset / drag.width),
    );
    drag.sidebar.setAttribute('data-mobile-files-dragging', '');
  };

  readonly onTouchEnd = (event: TouchEvent) => {
    const origin = this.start;
    const drag = origin?.drag;
    const touch = event.changedTouches[0];
    if (!drag || event.touches.length || touch?.identifier !== origin.id) {
      this.onTouchCancel();
      return;
    }

    const dx = touch.clientX - origin.x;
    const distance = origin.direction * dx;
    const flick =
      distance >= FLICK_DISTANCE &&
      origin.direction * drag.velocity >= FLICK_VELOCITY &&
      event.timeStamp - drag.lastTime <= FLICK_TIMEOUT;
    const initialDistance =
      origin.direction === 1
        ? drag.width + drag.initialOffset
        : -drag.initialOffset;
    const settleDistance = drag.width * SETTLE_FRACTION;
    const threshold =
      origin.direction === 1
        ? Math.min(settleDistance, MAX_OPEN_DISTANCE)
        : settleDistance;
    if (initialDistance + distance >= threshold || flick) {
      if (origin.direction === 1) this.open();
      else this.dismiss();
    } else {
      this.onTouchCancel();
    }
  };

  readonly onTouchCancel = () => {
    const sidebar = this.start?.drag?.sidebar;
    this.start = null;
    sidebar?.removeAttribute('data-mobile-files-dragging');
    sidebar?.style.removeProperty('--mr-files-offset');
    sidebar?.style.removeProperty('--mr-files-progress');
  };
}
