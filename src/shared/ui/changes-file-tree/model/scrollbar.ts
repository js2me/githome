import { OverlayScrollbars } from 'overlayscrollbars';

export const mountChangesScrollbar = (viewport: HTMLElement) => {
  const host = viewport.parentElement;
  if (!host) return;

  // Keep the actual scroll element owned by React and observed by TanStack.
  return OverlayScrollbars(
    { target: host, elements: { viewport, padding: false, content: false } },
    {
      overflow: { x: 'hidden' },
      scrollbars: {
        theme: 'os-theme-changes-tree',
        autoHide: 'leave',
        autoHideDelay: 650,
        autoHideSuspend: true,
        clickScroll: 'instant',
      },
    },
  );
};
