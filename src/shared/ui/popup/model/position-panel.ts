export const supportsPopover =
  typeof HTMLElement !== 'undefined' &&
  typeof HTMLElement.prototype.showPopover === 'function';

export function trackFloatingPanel(panel: HTMLElement, trigger: HTMLElement) {
  const listeners = new AbortController();
  const update = () => {
    const { clientWidth: width, clientHeight: height } =
      document.documentElement;
    const anchor = trigger.getBoundingClientRect();
    const edge = 8;
    const gap = 6;
    const below = height - anchor.bottom - gap - edge;
    const above = anchor.top - gap - edge;
    const openAbove = below < Math.min(above, height * 0.45);
    const room = Math.max(0, openAbove ? above : below);

    panel.style.maxWidth = `${Math.max(0, width - 2 * edge)}px`;
    panel.style.maxHeight = `min(var(--popup-max-height, 100dvh), ${room}px)`;
    panel.style.top = openAbove ? 'auto' : `${anchor.bottom + gap}px`;
    panel.style.bottom = openAbove ? `${height - anchor.top + gap}px` : 'auto';

    const panelWidth = panel.getBoundingClientRect().width;
    const start =
      getComputedStyle(trigger).direction === 'rtl'
        ? anchor.right - panelWidth
        : anchor.left;
    panel.style.left = `${Math.max(edge, Math.min(start, width - panelWidth - edge))}px`;
  };
  window.addEventListener('resize', update, { signal: listeners.signal });
  window.addEventListener(
    'scroll',
    (event) => {
      if (!(event.target instanceof Node) || !panel.contains(event.target))
        update();
    },
    { capture: true, passive: true, signal: listeners.signal },
  );
  update();
  return () => listeners.abort();
}
