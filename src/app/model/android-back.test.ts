import { expect, it, vi } from 'vitest';
import { requestDialogClose } from './android-back';

it('asks a native dialog to close so unsaved changes can be protected', () => {
  const requestClose = vi.fn(),
    close = vi.fn();
  requestDialogClose({ requestClose, close } as unknown as HTMLDialogElement);
  expect(requestClose).toHaveBeenCalledOnce();
  expect(close).not.toHaveBeenCalled();
});

it('respects canceled close requests in older Android WebViews', () => {
  const target = Object.assign(new EventTarget(), { close: vi.fn() });
  const dismiss = () =>
    requestDialogClose(target as unknown as HTMLDialogElement);
  target.addEventListener('cancel', (e) => e.preventDefault(), { once: true });
  dismiss();
  expect(target.close).not.toHaveBeenCalled();
  dismiss();
  expect(target.close).toHaveBeenCalledOnce();
});
