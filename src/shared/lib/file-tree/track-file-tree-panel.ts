export function createFileTreePanelRef() {
  let stopTracking: (() => void) | undefined;
  return (panel: HTMLElement | null) => {
    stopTracking?.();
    stopTracking = panel ? trackFileTreePanel(panel) : undefined;
  };
}

function trackFileTreePanel(panel: HTMLElement) {
  const controller = new AbortController();
  let frame: number | undefined;
  const sync = () => {
    frame = undefined;
    const top = `${Math.ceil(panel.getBoundingClientRect().top)}px`;
    if (panel.style.getPropertyValue('--files-tree-viewport-top') !== top)
      panel.style.setProperty('--files-tree-viewport-top', top);
  };
  const schedule = () => {
    frame ??= requestAnimationFrame(sync);
  };
  const { signal } = controller;
  window.addEventListener('scroll', schedule, { passive: true, signal });
  window.addEventListener('resize', schedule, { signal });
  const observer = new ResizeObserver(schedule);
  if (panel.parentElement) observer.observe(panel.parentElement);
  const toolbar = panel.parentElement?.previousElementSibling;
  if (toolbar) observer.observe(toolbar);
  sync();

  return () => {
    controller.abort();
    observer.disconnect();
    if (frame !== undefined) cancelAnimationFrame(frame);
  };
}
