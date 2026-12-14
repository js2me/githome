// Allow a thumb swipe from well inside Android's system Back area.
const startAreaFraction = 0.42;
const maxStartAreaWidth = 180;
const intentDistance = 8;
const directionBias = 1.5;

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
        pullDownHeight: number;
        vertical: boolean;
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
      const open = picker.isOpen();
      if (
        !open &&
        document.querySelector(
          'dialog[open], [role="dialog"][aria-modal="true"], .mr-files-inner[data-mobile-open="true"]',
        )
      ) {
        return;
      }

      const touch = event.touches[0];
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

      const panel = root.querySelector<HTMLElement>('.workbench-picker-panel');
      if (!panel?.offsetWidth) return;
      start = {
        id: touch.identifier,
        x: touch.clientX,
        y: touch.clientY,
        open,
        root,
        width: panel.offsetWidth,
        pullDownHeight:
          open &&
          target.closest('.workspace-drawer-heading') &&
          window.matchMedia('(orientation: portrait)').matches
            ? panel.offsetHeight
            : 0,
        vertical: false,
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
      const dy = touch.clientY - start.y;
      if (!start.dragging) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < intentDistance) return;
        start.vertical =
          start.pullDownHeight > 0 && dy > Math.abs(dx) * directionBias;
        if (
          !start.vertical &&
          (start.open ? dx : -dx) <= Math.abs(dy) * directionBias
        ) {
          cancel();
          return;
        }
        start.dragging = true;
        start.root.toggleAttribute('data-workspace-swipe-x', !start.vertical);
        start.root.setAttribute('data-workspace-dragging', '');
      }
      event.preventDefault();
      const size = start.vertical ? start.pullDownHeight : start.width;
      const offset = Math.max(
        0,
        Math.min(size, (start.open ? 0 : size) + (start.vertical ? dy : dx)),
      );
      start.root.style.setProperty('--workspace-drawer-offset', `${offset}px`);
      start.root.style.setProperty(
        '--workspace-drawer-progress',
        String(1 - offset / size),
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
      if (origin.vertical) {
        if (
          touch.clientY - origin.y >=
          Math.min(80, origin.pullDownHeight * 0.3)
        )
          picker.close();
        return;
      }
      const dx = touch.clientX - origin.x;
      const threshold = origin.width * 0.3;
      if (origin.open && dx >= Math.min(100, threshold)) picker.close();
      if (!origin.open && -dx >= Math.min(72, threshold)) picker.open();
    },
    { passive: false, signal },
  );

  document.addEventListener('touchcancel', cancel, { passive: true, signal });
  signal.addEventListener('abort', cancel, { once: true });
}
