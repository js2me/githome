const intentDistance = 12;
const refreshDistance = 84;
const verticalBias = 1.5;

const canStartPull = (event: TouchEvent) => {
  const target = event.target;
  if (!(target instanceof Element) || !target.closest('.workbench-main')) {
    return false;
  }
  const doc = target.ownerDocument;
  const page = doc.scrollingElement;
  if (!page || page.scrollTop > 1 || doc.querySelector('dialog[open]')) {
    return false;
  }

  return !event.composedPath().some((element) => {
    if (!(element instanceof Element) || element === page) return false;
    if (
      element.matches('input, textarea, select, [role="dialog"]') ||
      (element instanceof HTMLElement && element.isContentEditable)
    ) {
      return true;
    }
    const { overflowY, overscrollBehaviorY } = getComputedStyle(element);
    return (
      /^(auto|scroll|overlay)$/.test(overflowY) &&
      (element.scrollTop > 1 || overscrollBehaviorY !== 'auto')
    );
  });
};

export function connectPullToRefresh(
  target: EventTarget,
  refresh: () => void,
  signal: AbortSignal,
) {
  let start: { id: number; x: number; y: number; pulling: boolean } | undefined;
  const cancel = () => {
    start = undefined;
  };
  const options = { passive: true, signal };

  target.addEventListener(
    'touchstart',
    (input) => {
      cancel();
      const event = input as TouchEvent;
      if (event.touches.length !== 1 || !canStartPull(event)) return;
      const touch = event.touches[0];
      start = {
        id: touch.identifier,
        x: touch.clientX,
        y: touch.clientY,
        pulling: false,
      };
    },
    options,
  );

  target.addEventListener(
    'touchmove',
    (input) => {
      if (!start) return;
      const event = input as TouchEvent;
      const touch = event.touches[0];
      if (
        event.defaultPrevented ||
        event.touches.length !== 1 ||
        touch.identifier !== start.id
      ) {
        cancel();
        return;
      }
      if (start.pulling) return;
      const x = Math.abs(touch.clientX - start.x);
      const y = touch.clientY - start.y;
      if (Math.max(x, Math.abs(y)) < intentDistance) return;
      if (y < x * verticalBias) cancel();
      else start.pulling = true;
    },
    options,
  );

  target.addEventListener(
    'touchend',
    (input) => {
      const origin = start;
      cancel();
      const event = input as TouchEvent;
      const touch = event.changedTouches[0];
      if (
        event.defaultPrevented ||
        event.touches.length ||
        !origin ||
        touch?.identifier !== origin.id
      ) {
        return;
      }
      const y = touch.clientY - origin.y;
      const x = Math.abs(touch.clientX - origin.x);
      if (y >= refreshDistance && y >= x * verticalBias) refresh();
    },
    options,
  );

  target.addEventListener('touchcancel', cancel, options);
}
