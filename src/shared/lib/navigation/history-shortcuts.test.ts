import { expect, it, vi } from 'vitest';
import { connectHistoryShortcuts } from './history-shortcuts';

const keydown = (options: KeyboardEventInit = {}) =>
  Object.assign(new Event('keydown', { cancelable: true }), {
    altKey: true,
    key: 'ArrowLeft',
    ...options,
  });

it('navigates one history entry and consumes either Alt-arrow chord', () => {
  const target = new EventTarget();
  const navigate = vi.fn();
  connectHistoryShortcuts(target, navigate);

  for (const key of ['ArrowLeft', 'ArrowRight']) {
    const event = keydown({ key });
    target.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  }
  expect(navigate.mock.calls).toEqual([[-1], [1]]);
});

it('ignores other chords and composition, and does not repeat navigation', () => {
  const target = new EventTarget();
  const navigate = vi.fn();
  const disconnect = connectHistoryShortcuts(target, navigate);

  for (const option of [
    { altKey: false },
    { ctrlKey: true },
    { shiftKey: true },
    { metaKey: true },
    { isComposing: true },
    { key: 'ArrowUp' },
  ]) {
    const event = keydown(option);
    target.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  }
  const handled = keydown();
  handled.preventDefault();
  target.dispatchEvent(handled);

  const repeat = keydown({ repeat: true });
  target.dispatchEvent(repeat);
  expect(repeat.defaultPrevented).toBe(true);

  disconnect();
  const afterDisconnect = keydown();
  target.dispatchEvent(afterDisconnect);
  expect(afterDisconnect.defaultPrevented).toBe(false);
  expect(navigate).not.toHaveBeenCalled();
});
