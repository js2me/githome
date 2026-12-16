import { flushSync } from 'react-dom';

export function startDrawerDrag(
  root: HTMLElement,
  draggingAttribute: string,
  panel: HTMLElement,
  backdrop: HTMLElement,
  axis: 'x' | 'y',
) {
  // Separate markers keep the file tree out of the footer's :has() selector.
  root.setAttribute(draggingAttribute, '');
  return {
    move(offset: number, progress: number) {
      // Inherited custom properties would restyle the whole tree on every move.
      panel.style.transform =
        axis === 'x'
          ? `translate3d(${offset}px, 0, 0)`
          : `translate3d(0, ${offset}px, 0)`;
      backdrop.style.opacity = String(progress);
    },
    finish(commit?: () => void) {
      // Keep the finger position through React's attribute and focus updates.
      // Removing it earlier starts a transition back to the previous state.
      if (commit) flushSync(commit);
      root.removeAttribute(draggingAttribute);
      panel.style.removeProperty('transform');
      backdrop.style.removeProperty('opacity');
    },
  };
}
