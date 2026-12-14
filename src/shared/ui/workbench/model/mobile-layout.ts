import { mediaQuery } from 'mobx-web-api';

export const isMobileWorkbench = () =>
  mediaQuery.match(
    '(max-width: 767px) and (any-pointer: coarse), (orientation: landscape) and (max-height: 480px) and (pointer: coarse)',
  );

export function workbenchContentBottom() {
  const { scrollPaddingBottom } = getComputedStyle(document.documentElement);
  return window.innerHeight - (parseFloat(scrollPaddingBottom) || 0);
}
