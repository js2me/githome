import { mediaQuery } from 'mobx-web-api';

export const isMobileWorkbench = () =>
  mediaQuery.match(
    '(max-width: 767px) and (any-pointer: coarse), (orientation: landscape) and (max-height: 480px) and (pointer: coarse)',
  );

// Root :has() selectors can restyle the entire diff on each keystroke in Electron.
export function attachWorkbenchFooter(footer: HTMLElement | null) {
  document.documentElement.toggleAttribute('data-workbench-footer', !!footer);
}

export function workbenchContentBottom() {
  const { scrollPaddingBottom } = getComputedStyle(document.documentElement);
  return window.innerHeight - (parseFloat(scrollPaddingBottom) || 0);
}
