export const mobileWorkspacePickerQuery =
  '(max-width: 767px) and (any-pointer: coarse), (orientation: landscape) and (max-height: 480px) and (pointer: coarse)';

// Allow a thumb swipe from well inside Android's system Back area.
const startAreaFraction = 0.42;
const maxStartAreaWidth = 180;
const intentDistance = 8;
const horizontalBias = 1.5;

function keepsHorizontalScroll(event: TouchEvent) {
  return event.composedPath().some((target) => {
    if (!(target instanceof HTMLElement)) return false;
    if (target.isContentEditable || target.matches('input, textarea, select')) {
      return true;
    }
    const { overflowX } = getComputedStyle(target);
    return (
      /^(auto|scroll|overlay)$/.test(overflowX) &&
      target.scrollWidth > target.clientWidth + 1
    );
  });
}

export function connectPickerSwipe(
  picker: {
    root: () => HTMLElement | null;
    isMobile: () => boolean;
    isOpen: () => boolean;
    open: () => void;
    close: () => void;
  },
  signal: AbortSignal,
) {
  let start:
    | {
        id: number;
        x: number;
        y: number;
        open: boolean;
        root: HTMLElement;
        width: number;
        dragging: boolean;
      }
    | undefined;

  const cancel = () => {
    if (start?.dragging) {
      start.root.removeAttribute('data-workspace-dragging');
      start.root.style.removeProperty('--workspace-drawer-offset');
      start.root.style.removeProperty('--workspace-drawer-progress');
    }
    start = undefined;
  };

  document.addEventListener(
    'touchstart',
    (event) => {
      cancel();
      const root = picker.root();
      if (!root || !picker.isMobile() || event.touches.length !== 1) return;
      const target = event.target;
      if (!(target instanceof Element) || !target.closest('.workbench')) return;
      if (
        document.querySelector(
          'dialog[open], [role="dialog"][aria-modal="true"], .mr-files-inner[data-mobile-open="true"]',
        )
      ) {
        return;
      }

      const touch = event.touches[0];
      const open = picker.isOpen();
      if (open) {
        if (
          !target.closest('.workbench-picker-panel, .workspace-drawer-backdrop')
        ) {
          return;
        }
      } else {
        const viewportWidth = window.innerWidth;
        const startArea = Math.min(
          maxStartAreaWidth,
          viewportWidth * startAreaFraction,
        );
        if (
          touch.clientX < viewportWidth - startArea ||
          target.closest('[data-workspace-swipe-ignore]')
        ) {
          return;
        }
      }
      if (keepsHorizontalScroll(event)) return;

      const width = root.querySelector<HTMLElement>(
        '.workbench-picker-panel',
      )?.offsetWidth;
      if (!width) return;
      start = {
        id: touch.identifier,
        x: touch.clientX,
        y: touch.clientY,
        open,
        root,
        width,
        dragging: false,
      };
    },
    { passive: true, signal },
  );

  document.addEventListener(
    'touchmove',
    (event) => {
      if (!start) return;
      const touch = event.touches[0];
      if (
        event.defaultPrevented ||
        !event.cancelable ||
        event.touches.length !== 1 ||
        touch.identifier !== start.id ||
        !picker.isMobile() ||
        picker.isOpen() !== start.open
      ) {
        cancel();
        return;
      }
      const dx = touch.clientX - start.x;
      if (!start.dragging) {
        const dy = Math.abs(touch.clientY - start.y);
        if (Math.max(Math.abs(dx), dy) < intentDistance) return;
        if ((start.open ? dx : -dx) <= dy * horizontalBias) {
          cancel();
          return;
        }
        start.dragging = true;
        start.root.setAttribute('data-workspace-dragging', '');
      }
      event.preventDefault();
      const offset = Math.max(
        0,
        Math.min(start.width, (start.open ? 0 : start.width) + dx),
      );
      start.root.style.setProperty('--workspace-drawer-offset', `${offset}px`);
      start.root.style.setProperty(
        '--workspace-drawer-progress',
        String(1 - offset / start.width),
      );
    },
    { passive: false, signal },
  );

  document.addEventListener(
    'touchend',
    (event) => {
      const origin = start;
      cancel();
      const touch = event.changedTouches[0];
      if (
        !origin?.dragging ||
        event.touches.length ||
        touch?.identifier !== origin.id ||
        picker.isOpen() !== origin.open
      ) {
        return;
      }
      if (event.cancelable) event.preventDefault();
      const dx = touch.clientX - origin.x;
      if (origin.open && dx >= origin.width * 0.3) picker.close();
      if (!origin.open && -dx >= Math.min(72, origin.width * 0.3))
        picker.open();
    },
    { passive: false, signal },
  );

  document.addEventListener('touchcancel', cancel, { passive: true, signal });
  signal.addEventListener('abort', cancel, { once: true });
}
