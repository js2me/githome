const gestureGap = 180;
const intentDistance = 12;
const swipeDistance = 90;
const horizontalBias = 1.5;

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

export function connectHistoryGestures(
  target: EventTarget,
  navigate: (direction: -1 | 1) => void,
  options?: {
    canNavigate?: (direction: -1 | 1) => boolean;
    preview?: (state: HistoryGesturePreview | null) => void;
  },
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
  const showPreview = (state: HistoryGesturePreview) => {
    if (!options?.preview) return;
    clearTimeout(dismissTimer);
    options.preview(state);
    dismissTimer = setTimeout(hidePreview, gestureGap);
  };

  const onWheel = (input: Event) => {
    const event = input as WheelEvent;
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

    if (axis !== 'horizontal' || distance < intentDistance) {
      hidePreview();
      return;
    }
    const direction = horizontal < 0 ? -1 : 1;
    if (options?.canNavigate?.(direction) === false) {
      hidePreview();
      return;
    }
    const committed = packets >= 3 && distance >= swipeDistance;
    showPreview({
      direction,
      progress: Math.min(distance / swipeDistance, 1),
      committed,
    });
    if (!committed) return;
    // Momentum wheel events belong to the same gesture, even after navigation.
    axis = 'blocked';
    navigate(direction);
  };

  target.addEventListener('wheel', onWheel, { passive: true });
  return () => {
    hidePreview();
    target.removeEventListener('wheel', onWheel);
  };
}
