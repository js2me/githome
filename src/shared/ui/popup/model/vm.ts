import { reaction } from '@xmob/core';
import type { JSX } from 'solid-js';
import { createRef } from 'yummies/mobx';
import { VM } from '@/shared/lib/view-models/vm';
import { supportsPopover, trackFloatingPanel } from './position-panel';

interface PopupPayload {
  isOpen: boolean;
  onClose: () => void;
  className?: string;
  unwrapped?: boolean;
  children: JSX.Element;
}
export class PopupVM extends VM<PopupPayload> {
  readonly trigger = createRef<HTMLElement>();
  readonly panel = createRef<HTMLDivElement>();
  private listeners: AbortController | null = null;
  private stopTracking: (() => void) | undefined;
  readonly setFloatingPanel = (panel: HTMLDivElement | null) => {
    this.stopTracking?.();
    this.stopTracking = undefined;
    this.panel(panel);
    const trigger = this.trigger.current;
    if (!panel || !trigger) return;
    if (supportsPopover) {
      // Keep the DOM ancestry for theme and tab order, but escape ancestor overflow.
      const focused = document.activeElement;
      panel.setAttribute('popover', 'manual');
      panel.showPopover();
      if (focused instanceof HTMLElement && panel.contains(focused)) {
        focused.focus({
          preventScroll: true,
        });
      }
    }
    this.stopTracking = trackFloatingPanel(panel, trigger);
  };
  willMount() {
    reaction(
      () => this.payload.isOpen,
      (isOpen) => {
        this.listeners?.abort();
        this.listeners = null;
        if (!isOpen) return;
        this.listeners = new AbortController();
        const { signal } = this.listeners;
        document.addEventListener(
          'mousedown',
          (event) => {
            const target = event.target as Node;
            if (
              !this.panel.current?.contains(target) &&
              !this.trigger.current?.contains(target)
            ) {
              this.payload.onClose();
            }
          },
          {
            signal,
          },
        );
        document.addEventListener(
          'keydown',
          (event) => {
            if (event.key !== 'Escape' || event.defaultPrevented) return;
            event.preventDefault();
            if (this.panel.current?.contains(document.activeElement)) {
              this.trigger.current?.focus({
                preventScroll: true,
              });
            }
            this.payload.onClose();
          },
          {
            signal,
          },
        );
      },
      {
        fireImmediately: true,
        signal: this.unmountSignal,
      },
    );
  }
  didUnmount() {
    this.listeners?.abort();
    this.stopTracking?.();
  }
}
