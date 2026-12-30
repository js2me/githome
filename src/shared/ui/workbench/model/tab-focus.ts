import { createRef } from 'yummies/mobx';

export function revealWorkbenchTab(
  tab?: HTMLElement | null,
  inline: 'nearest' | 'start' = 'nearest',
) {
  const scroller = tab?.closest('.workbench-tab-scroll');
  if (!tab || !scroller) return;
  const item = tab.getBoundingClientRect();
  const viewport = scroller.getBoundingClientRect();
  if (
    item.left < viewport.left ||
    (inline === 'start' && item.right > viewport.right)
  )
    scroller.scrollLeft += item.left - viewport.left;
  else if (item.right > viewport.right)
    scroller.scrollLeft += item.right - viewport.right;
}

export class WorkbenchTabFocus {
  readonly homeRef = createRef<HTMLButtonElement>();
  readonly activeClose = createRef<HTMLButtonElement>();
  readonly activeTab = createRef<HTMLButtonElement>({
    onChange: (button) => revealWorkbenchTab(button?.parentElement),
  });
  private frame = 0;

  constructor(private readonly isMacDesktop: boolean) {}

  get closeKeyShortcuts() {
    return this.isMacDesktop ? 'Control+F4 Meta+W' : 'Control+F4';
  }

  connectShortcuts(target: EventTarget, signal: AbortSignal) {
    target.addEventListener(
      'keydown',
      (input) => {
        const event = input as KeyboardEvent;
        if (event.altKey || event.isComposing || event.defaultPrevented) return;

        const control = event.ctrlKey && !event.metaKey;
        const close =
          !event.shiftKey &&
          ((control && event.key === 'F4') ||
            (this.isMacDesktop &&
              event.metaKey &&
              !event.ctrlKey &&
              (event.code === 'KeyW' || event.key === 'w')));
        const cycle = control && event.key === 'Tab';
        if (!close && !cycle) return;

        event.preventDefault();
        event.stopPropagation();
        if (event.repeat || globalThis.document?.querySelector('dialog:modal'))
          return;
        if (close) this.activeClose.current?.click();
        else this.selectAdjacentTab(event.shiftKey ? -1 : 1);
      },
      { capture: true, signal },
    );
  }

  private selectAdjacentTab(direction: -1 | 1) {
    const home = this.homeRef.current;
    const scroller = home?.closest('.workbench-tab-scroll');
    if (!home || !scroller) return;
    const tabs = [
      home,
      ...scroller.querySelectorAll<HTMLButtonElement>('.workbench-tab-target'),
    ];
    if (tabs.length < 2) return;

    const index = Math.max(0, tabs.indexOf(this.activeTab.current ?? home));
    const next = tabs[(index + direction + tabs.length) % tabs.length];
    if (next === home) scroller.scrollLeft = 0;
    next.focus({ preventScroll: true });
    next.click();
  }

  restoreFocus = (target: HTMLElement) => {
    if (
      !target.contains(document.activeElement) &&
      document.activeElement !== document.body
    )
      return;
    this.dispose();
    this.frame = requestAnimationFrame(() => {
      (this.activeTab.current ?? this.homeRef.current)?.focus({
        preventScroll: true,
      });
    });
  };

  dispose() {
    cancelAnimationFrame(this.frame);
  }
}
