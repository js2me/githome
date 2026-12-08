const gestureGap = 180;
const intentDistance = 12;
const swipeDistance = 90;
const horizontalBias = 1.5;
// Chromium truncates legacy wheel ticks to integers. Do not mistake a
// subpixel physical delta with truncated ticks for an inertial packet.
const minimumMomentumDelta = 4;

type ChromiumWheelEvent = WheelEvent & {
  wheelDeltaX?: number;
  wheelDeltaY?: number;
};

export interface HistoryGesturePreview {
  direction: -1 | 1;
  progress: number;
  committed: boolean;
}

const keepsHorizontalScroll = (path: EventTarget[]) =>
  path.some((target) => {
    if (!(target instanceof Element)) return false;
    if (
      target.matches(
        'dialog[open], [role="dialog"], input, textarea, select',
      ) ||
      (target instanceof HTMLElement && target.isContentEditable)
    ) {
      return true;
    }

    const { overflowX, overscrollBehaviorX } = getComputedStyle(target);
    if (overscrollBehaviorX === 'contain' || overscrollBehaviorX === 'none') {
      return true;
    }
    return (
      (overflowX === 'auto' ||
        overflowX === 'scroll' ||
        overflowX === 'overlay') &&
      target.scrollWidth > target.clientWidth + 1
    );
  });

interface HistoryGestureOptions {
  canNavigate?: (direction: -1 | 1) => boolean;
  preview?: (state: HistoryGesturePreview | null) => void;
}

type NativeSwipe = (listener: (direction: -1 | 1) => void) => () => void;

export function connectHistoryGestures(
  target: EventTarget,
  navigate: (direction: -1 | 1) => void,
  source: 'linux-wheel' | NativeSwipe,
  options?: HistoryGestureOptions,
) {
  let lastEventAt = -Infinity;
  let axis: 'pending' | 'horizontal' | 'blocked' = 'pending';
  let horizontal = 0;
  let vertical = 0;
  let packets = 0;
  let dismissTimer: ReturnType<typeof setTimeout> | undefined;

  const hidePreview = () => {
    if (dismissTimer === undefined) return;
    clearTimeout(dismissTimer);
    dismissTimer = undefined;
    options?.preview?.(null);
  };
  const commit = (direction: -1 | 1) => {
    if (options?.canNavigate?.(direction) === false) return;
    if (options?.preview) {
      clearTimeout(dismissTimer);
      options.preview({ direction, progress: 1, committed: true });
      dismissTimer = setTimeout(hidePreview, gestureGap);
    }
    navigate(direction);
  };

  if (typeof source === 'function') {
    const unsubscribe = source(commit);
    return () => {
      hidePreview();
      unsubscribe();
    };
  }

  const finishGesture = (event: ChromiumWheelEvent) => {
    if (Math.abs(event.deltaX) < minimumMomentumDelta) return;
    const direction = horizontal < 0 ? -1 : 1;
    const canCommit =
      axis === 'horizontal' &&
      packets >= 3 &&
      Math.abs(horizontal) >= swipeDistance &&
      Math.sign(event.deltaX) === direction &&
      Math.abs(event.deltaX) > Math.abs(event.deltaY) * horizontalBias &&
      !keepsHorizontalScroll(event.composedPath());
    axis = 'blocked';
    if (canCommit) commit(direction);
  };

  const onWheel = (input: Event) => {
    const event = input as ChromiumWheelEvent;
    if (event.timeStamp - lastEventAt >= gestureGap) {
      hidePreview();
      axis = 'pending';
      horizontal = vertical = packets = 0;
    }
    lastEventAt = event.timeStamp;
    if (axis === 'blocked') return;

    // Read deltaMode first. Some implementations normalize deltas on access.
    if (
      event.deltaMode !== 0 ||
      event.defaultPrevented ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      axis = 'blocked';
      hidePreview();
      return;
    }

    // On Linux Chromium gives physical scroll packets wheel ticks, including
    // continuous trackball scrolling. Its touchpad fling has deltas but no
    // ticks. Wait for that confirmation rather than navigating while scrolling.
    if (event.wheelDeltaX === 0 && event.wheelDeltaY === 0) {
      finishGesture(event);
      return;
    }
    if (event.wheelDeltaX === undefined || event.wheelDeltaY === undefined) {
      axis = 'blocked';
      return;
    }

    horizontal += event.deltaX;
    vertical += Math.abs(event.deltaY);
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY) * horizontalBias) {
      packets++;
    }

    const distance = Math.abs(horizontal);
    if (vertical >= intentDistance && distance <= vertical * horizontalBias) {
      axis = 'blocked';
    } else if (
      axis === 'pending' &&
      distance >= intentDistance &&
      distance > vertical * horizontalBias
    ) {
      axis = keepsHorizontalScroll(event.composedPath())
        ? 'blocked'
        : 'horizontal';
    }
  };

  target.addEventListener('wheel', onWheel, { passive: true });
  return () => {
    hidePreview();
    target.removeEventListener('wheel', onWheel);
  };
}
