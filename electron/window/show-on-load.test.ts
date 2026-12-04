import { EventEmitter } from 'node:events';
import { expect, it, vi } from 'vitest';
import { showOnLoad } from './show-on-load';

function createWindow() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const pending = new Promise<void>((ready, fail) => {
    resolve = ready;
    reject = fail;
  });
  return {
    load: { resolve, reject },
    window: Object.assign(new EventEmitter(), {
      loadURL: vi.fn(() => pending),
      isDestroyed: vi.fn(() => false),
      isVisible: vi.fn(() => false),
      show: vi.fn(),
    }),
  };
}

it('shows after loading even if ready-to-show never fires', async () => {
  const { window, load } = createWindow();
  const opening = showOnLoad(window, 'https://app.test');
  expect(window.show).not.toHaveBeenCalled();
  load.resolve();
  await opening;
  expect(window.loadURL).toHaveBeenCalledWith('https://app.test');
  expect(window.show).toHaveBeenCalledOnce();
  expect(window.listenerCount('ready-to-show')).toBe(0);
});

it('honors an earlier ready-to-show without reopening the window after load', async () => {
  const { window, load } = createWindow();
  const opening = showOnLoad(window, 'https://app.test');
  window.emit('ready-to-show');
  expect(window.show).toHaveBeenCalledOnce();
  load.resolve();
  await opening;
  expect(window.show).toHaveBeenCalledOnce();
});

it('does not show a destroyed window or a window whose load failed', async () => {
  const closed = createWindow();
  closed.window.isDestroyed.mockReturnValue(true);
  closed.load.resolve();
  await showOnLoad(closed.window, 'https://app.test');
  expect(closed.window.show).not.toHaveBeenCalled();

  const failed = createWindow();
  const opening = showOnLoad(failed.window, 'https://app.test');
  failed.load.reject(new Error('load failed'));
  await expect(opening).rejects.toThrow('load failed');
  expect(failed.window.show).not.toHaveBeenCalled();
  expect(failed.window.listenerCount('ready-to-show')).toBe(0);
});
