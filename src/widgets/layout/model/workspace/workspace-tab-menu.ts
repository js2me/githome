import { actionBound, observableRef } from '@xmob/core';
import type { WorkspaceTab } from '@/features/workspace-navigation/model/workspace-tab';
import type { ElementEvent } from '@/shared/lib/solid/dom';

interface MenuContext {
  tab: WorkspaceTab;
  trigger: HTMLButtonElement;
  x: number;
  y: number;
}
const edge = 6;
export class WorkspaceTabMenu {
  @observableRef
  accessor context: MenuContext | null = null;
  private element: HTMLDivElement | null = null;
  connect(target: Window, signal: AbortSignal) {
    target.addEventListener('pointerdown', this.dismissOutside, {
      capture: true,
      signal,
    });
    target.addEventListener('wheel', this.dismissOutside, {
      capture: true,
      passive: true,
      signal,
    });
    target.addEventListener('resize', this.position, {
      signal,
    });
    target.addEventListener('blur', this.dismiss, {
      signal,
    });
  }
  @actionBound
  show(tab: WorkspaceTab, trigger: HTMLButtonElement, x: number, y: number) {
    this.context = {
      tab,
      trigger,
      x,
      y,
    };
    this.positionAndFocus();
  }
  @actionBound
  close(restoreFocus = false) {
    const context = this.context;
    this.context = null;
    if (restoreFocus && context?.trigger.isConnected)
      context.trigger.focus({
        preventScroll: true,
      });
  }
  attach = (element: HTMLDivElement | null) => {
    this.element = element;
    this.positionAndFocus();
  };
  onKeyDown = (event: ElementEvent<KeyboardEvent, HTMLDivElement>) => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') event.preventDefault();
      event.stopPropagation();
      this.close(true);
      return;
    }
    const { key } = event;
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) return;
    event.preventDefault();
    const items = this.menuItems;
    if (!items.length) return;
    const focused = document.activeElement;
    const current =
      focused instanceof HTMLButtonElement ? items.indexOf(focused) : -1;
    const index =
      key === 'Home'
        ? 0
        : key === 'End'
          ? items.length - 1
          : key === 'ArrowDown'
            ? (current + 1) % items.length
            : current <= 0
              ? items.length - 1
              : current - 1;
    items[index].focus({
      preventScroll: true,
    });
  };
  private get menuItems() {
    return Array.from(
      this.element?.querySelectorAll<HTMLButtonElement>(
        'button[role=menuitem]:not(:disabled)',
      ) ?? [],
    );
  }
  private position = () => {
    const { context, element } = this;
    if (!context || !element) return;
    const { width, height } = element.getBoundingClientRect();
    const { clientWidth, clientHeight } = document.documentElement;
    element.style.left = `${Math.max(edge, Math.min(context.x, clientWidth - width - edge))}px`;
    element.style.top = `${Math.max(edge, Math.min(context.y, clientHeight - height - edge))}px`;
  };
  private positionAndFocus() {
    this.position();
    this.menuItems[0]?.focus({
      preventScroll: true,
    });
  }
  private dismiss = () => this.close();
  private dismissOutside = (event: Event) => {
    if (event.target instanceof Node && !this.element?.contains(event.target))
      this.close();
  };
}
