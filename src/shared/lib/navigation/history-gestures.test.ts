import { expect, it, vi } from 'vitest';
import { connectHistoryGestures } from './history-gestures';

function wheel(
  target: EventTarget,
  timeStamp: number,
  options: WheelEventInit = {},
) {
  const event = Object.assign(new Event('wheel', { cancelable: true }), {
    deltaMode: 0,
    deltaX: -35,
    deltaY: 0,
    composedPath: () => [],
    ...options,
  });
  Object.defineProperty(event, 'timeStamp', { value: timeStamp });
  target.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(false);
}

it('goes back and forward once per swipe without consuming wheel events', () => {
  const target = new EventTarget();
  const navigate = vi.fn();
  const disconnect = connectHistoryGestures(target, navigate);

  for (const time of [0, 17, 33, 50, 80, 110]) wheel(target, time);
  for (const time of [400, 416, 432, 448]) wheel(target, time, { deltaX: 35 });
  expect(navigate.mock.calls).toEqual([[-1], [1]]);

  disconnect();
  for (const time of [700, 716, 732]) wheel(target, time);
  expect(navigate).toHaveBeenCalledTimes(2);
});

it('ignores diagonal and vertical scrolling, modified gestures, and isolated wheel steps', () => {
  const target = new EventTarget();
  const navigate = vi.fn();
  connectHistoryGestures(target, navigate);

  for (const time of [0, 17, 33]) wheel(target, time, { deltaY: 30 });
  wheel(target, 300, { deltaX: -13 });
  wheel(target, 317, { deltaX: 0, deltaY: 50 });
  for (const time of [333, 350, 367]) wheel(target, time);
  for (const time of [600, 617, 633]) wheel(target, time, { ctrlKey: true });
  for (const time of [900, 917, 933]) wheel(target, time, { shiftKey: true });
  for (const time of [1200, 1217, 1233]) wheel(target, time, { deltaMode: 1 });
  wheel(target, 1500, { deltaX: -120 });
  wheel(target, 1800, { deltaX: -120 });

  expect(navigate).not.toHaveBeenCalled();
});
