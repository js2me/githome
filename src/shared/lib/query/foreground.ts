import { Capacitor } from '@capacitor/core';
import { focusManager } from '@tanstack/query-core';

export const isAndroidInBackground = () =>
  !focusManager.isFocused() && Capacitor.getPlatform() === 'android';

// A native HTTP response can resolve even with WebView timers paused.
// Wait before requesting another page, keeping the current cursor.
export function waitForForeground(signal?: AbortSignal) {
  signal?.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    const unsubscribe = focusManager.subscribe((focused) => {
      if (!focused) return;
      unsubscribe();
      signal?.removeEventListener('abort', abort);
      resolve();
    });
    const abort = () => {
      unsubscribe();
      reject(signal?.reason);
    };
    signal?.addEventListener('abort', abort, { once: true });
  });
}
