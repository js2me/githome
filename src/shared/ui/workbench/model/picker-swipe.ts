import { startDrawerDrag } from '@/shared/lib/drawer-drag';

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
  const portraitMotion = window.matchMedia(
    '(orientation: portrait) and (prefers-reduced-motion: no-preference)',
  );
  let start:
    | {
        id: number;
        x: number;
        y: number;
        open: boolean;
        root: HTMLElement;
        panel: HTMLElement;
        backdrop: HTMLElement;
        width: number;
        pullDownHeight: number;
        vertical: boolean;
        drag?: ReturnType<typeof startDrawerDrag>;
      }
    | undefined;

  const cancel = () => {
    start?.drag?.finish();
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
      const backdrop = root.querySelector<HTMLElement>(
        '.workspace-drawer-backdrop',
      );
      const width = panel?.offsetWidth;
      if (!panel || !backdrop || !width) return;
      start = {
        id: touch.identifier,
        x: touch.clientX,
        y: touch.clientY,
        open,
        root,
        panel,
        backdrop,
        width,
        pullDownHeight:
          open &&
          target.closest('.workspace-drawer-heading') &&
          window.matchMedia('(orientation: portrait)').matches
            ? panel.offsetHeight
            : 0,
        vertical: false,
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
      if (!start.drag) {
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
        // Only an animated portrait sheet needs to remember the swipe axis.
        start.root.toggleAttribute(
          'data-workspace-swipe-x',
          !start.vertical && portraitMotion.matches,
        );
        start.drag = startDrawerDrag(
          start.root,
          'data-workspace-dragging',
          start.panel,
          start.backdrop,
          start.vertical ? 'y' : 'x',
        );
      }
      event.preventDefault();
      const size = start.vertical ? start.pullDownHeight : start.width;
      const offset = Math.max(
        0,
        Math.min(size, (start.open ? 0 : size) + (start.vertical ? dy : dx)),
      );
      start.drag.move(offset, 1 - offset / size);
    },
    { passive: false, signal },
  );

  document.addEventListener(
    'touchend',
    (event) => {
      const origin = start;
      const touch = event.changedTouches[0];
      if (
        !origin?.drag ||
        event.touches.length ||
        touch?.identifier !== origin.id ||
        picker.isOpen() !== origin.open
      ) {
        cancel();
        return;
      }
      start = undefined;
      if (event.cancelable) event.preventDefault();
      const distance = origin.vertical
        ? touch.clientY - origin.y
        : (touch.clientX - origin.x) * (origin.open ? 1 : -1);
      const threshold = origin.vertical
        ? Math.min(80, origin.pullDownHeight * 0.3)
        : Math.min(origin.open ? 100 : 72, origin.width * 0.3);
      const commit = origin.open ? picker.close : picker.open;
      origin.drag.finish(distance >= threshold ? commit : undefined);
    },
    { passive: false, signal },
  );

  document.addEventListener('touchcancel', cancel, { passive: true, signal });
  signal.addEventListener('abort', cancel, { once: true });
}
