import { expect, it, vi } from 'vitest';
import { connectHistoryGestures } from './history-gestures';

type WheelPacket = WheelEventInit & {
  wheelDeltaX?: number;
  wheelDeltaY?: number;
};

function wheel(
  target: EventTarget,
  timeStamp: number,
  options: WheelPacket = {},
) {
  const { deltaX = -35, deltaY = 0 } = options;
  const event = Object.assign(new Event('wheel', { cancelable: true }), {
    deltaMode: 0,
    deltaX,
    deltaY,
    wheelDeltaX: Math.trunc(-deltaX),
    wheelDeltaY: Math.trunc(-deltaY),
    composedPath: () => [],
    ...options,
  });
  Object.defineProperty(event, 'timeStamp', { value: timeStamp });
  target.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(false);
}

const scroll = (target: EventTarget, start: number, options?: WheelPacket) => {
  for (const offset of [0, 16, 32, 48]) wheel(target, start + offset, options);
};
const momentum = (target: EventTarget, time: number, deltaX = -12) => {
  wheel(target, time, { deltaX, wheelDeltaX: 0, wheelDeltaY: 0 });
};

it('ignores horizontal trackball scrolling without opening an indicator', () => {
  const target = new EventTarget();
  const navigate = vi.fn();
  const preview = vi.fn();
  const disconnect = connectHistoryGestures(target, navigate, 'linux-wheel', {
    preview,
  });

  scroll(target, 0, { deltaX: -35.5 });
  wheel(target, 60, { deltaX: -0.7 });
  wheel(target, 64, { deltaX: 0 });
  scroll(target, 300, { deltaX: 120, wheelDeltaX: -120 });
  scroll(target, 600, { wheelDeltaX: undefined });
  expect(preview).not.toHaveBeenCalled();
  expect(navigate).not.toHaveBeenCalled();
  disconnect();
});

it('goes back and forward once per trackpad fling, then hides the indicator', () => {
  vi.useFakeTimers();
  const target = new EventTarget();
  const navigate = vi.fn();
  const preview = vi.fn();
  const disconnect = connectHistoryGestures(target, navigate, 'linux-wheel', {
    preview,
  });

  try {
    scroll(target, 0);
    expect(preview).not.toHaveBeenCalled();
    momentum(target, 65);
    momentum(target, 82);
    momentum(target, 100);
    expect(navigate.mock.calls).toEqual([[-1]]);
    expect(preview).toHaveBeenLastCalledWith({
      direction: -1,
      progress: 1,
      committed: true,
    });

    vi.advanceTimersByTime(180);
    expect(preview).toHaveBeenLastCalledWith(null);
    scroll(target, 400, { deltaX: 35 });
    momentum(target, 465, 12);
    expect(navigate.mock.calls).toEqual([[-1], [1]]);

    disconnect();
    scroll(target, 700);
    momentum(target, 765);
    expect(navigate).toHaveBeenCalledTimes(2);
  } finally {
    disconnect();
    vi.useRealTimers();
  }
});

it('ignores scrolling that is diagonal, vertical, modified, cancelled or too short', () => {
  const target = new EventTarget();
  const navigate = vi.fn();
  const disconnect = connectHistoryGestures(target, navigate, 'linux-wheel');
  scroll(target, 0, { deltaY: 30 });
  momentum(target, 65);
  wheel(target, 300, { deltaX: -13 });
  wheel(target, 317, { deltaX: 0, deltaY: 50 });
  scroll(target, 333);
  momentum(target, 399);
  scroll(target, 600, { ctrlKey: true });
  momentum(target, 665);
  scroll(target, 900, { shiftKey: true });
  momentum(target, 965);
  scroll(target, 1200, { deltaMode: 1 });
  momentum(target, 1265);
  scroll(target, 1500, { deltaX: -20 });
  momentum(target, 1565);
  scroll(target, 1800);
  momentum(target, 1865, 12);
  scroll(target, 2100);
  momentum(target, 2400);

  expect(navigate).not.toHaveBeenCalled();
  disconnect();
});

it('does not preview or traverse history when the direction is unavailable', () => {
  const target = new EventTarget();
  const navigate = vi.fn();
  const preview = vi.fn();
  const disconnect = connectHistoryGestures(target, navigate, 'linux-wheel', {
    canNavigate: () => false,
    preview,
  });
  scroll(target, 0);
  momentum(target, 65);
  expect(preview).not.toHaveBeenCalled();
  expect(navigate).not.toHaveBeenCalled();
  disconnect();
});

it('uses native swipes instead of wheel packets when subscribed to native input', () => {
  const target = new EventTarget();
  const navigate = vi.fn();
  const unsubscribe = vi.fn();
  const subscribe = vi.fn(
    (_listener: (direction: -1 | 1) => void) => unsubscribe,
  );
  const disconnect = connectHistoryGestures(target, navigate, subscribe);

  scroll(target, 0);
  momentum(target, 65);
  expect(navigate).not.toHaveBeenCalled();
  subscribe.mock.calls[0][0](-1);
  expect(navigate).toHaveBeenCalledExactlyOnceWith(-1);
  disconnect();
  expect(unsubscribe).toHaveBeenCalledOnce();
});
