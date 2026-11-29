import { createRef } from 'yummies/mobx';

export class WorkbenchTabFocus {
  readonly homeRef = createRef<HTMLButtonElement>();
  readonly activeTab = createRef<HTMLButtonElement>({
    onChange: (button) => {
      const scroller = button?.closest('.workbench-tab-scroll');
      const tab = button?.parentElement;
      if (!tab || !scroller) return;
      const item = tab.getBoundingClientRect();
      const viewport = scroller.getBoundingClientRect();
      if (item.left < viewport.left)
        scroller.scrollLeft += item.left - viewport.left;
      if (item.right > viewport.right)
        scroller.scrollLeft += item.right - viewport.right;
    },
  });
  private frame = 0;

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
