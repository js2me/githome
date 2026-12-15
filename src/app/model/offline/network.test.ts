import {
  focusManager,
  onlineManager,
  QueryClient,
  QueryObserver,
} from '@tanstack/query-core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { isOnline } from '@/shared/lib/query/connectivity';
import { connectNetwork } from './network';
import { watchConnection } from './reconnect';

type Status = { connected: boolean };
const native = vi.hoisted(() => {
  const remove = vi.fn(async () => {});
  return {
    platform: 'android',
    getStatus: vi.fn(async () => ({ connected: true })),
    addListener: vi.fn(
      async (_event: string, _listener: (status: Status) => void) => ({
        remove,
      }),
    ),
    remove,
  };
});

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    getPlatform: () => native.platform,
    isNativePlatform: () => native.platform === 'android',
  },
  registerPlugin: (name: string) => {
    expect(name).toBe('GitHomeNetwork');
    return native;
  },
}));

const notify = (connected: boolean) =>
  native.addListener.mock.calls[0][1]({ connected });
let network: ReturnType<typeof connectNetwork>;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('navigator', { onLine: false });
  vi.stubGlobal('window', new EventTarget());
  native.platform = 'android';
  onlineManager.setEventListener((setOnline) => {
    const offline = () => setOnline(false);
    window.addEventListener('offline', offline);
    return () => window.removeEventListener('offline', offline);
  });
});

afterEach(() => {
  network?.dispose();
  onlineManager.setEventListener(() => undefined);
  onlineManager.setOnline(true);
  focusManager.setFocused(undefined);
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it.each([true, false])(
  'recovers despite an offline WebView when the VPN connects (visible: %s)',
  async (visible) => {
    const client = new QueryClient();
    const connection = watchConnection(client);
    client.mount();
    network = connectNetwork(connection.retryFailedReads);
    await network?.ready;
    window.dispatchEvent(new Event('offline'));
    expect(isOnline()).toBe(true);

    const read = vi
      .fn()
      .mockRejectedValueOnce(
        Object.assign(new Error(), { code: 'UnknownHostException' }),
      )
      .mockResolvedValueOnce('via VPN')
      .mockResolvedValue('reconnected');
    const observer = new QueryObserver(client, {
      queryKey: [
        'merge-request-detail',
        'work',
        'https://gitlab.example',
        null,
        1,
        87,
      ],
      queryFn: read,
      retry: false,
      refetchOnWindowFocus: false,
      staleTime: Infinity,
    });
    const stop = observer.subscribe(() => {});
    try {
      await vi.advanceTimersByTimeAsync(0);
      expect(read).toHaveBeenCalledOnce();
      if (!visible) focusManager.setFocused(false);
      notify(true);
      if (!visible) {
        await vi.advanceTimersByTimeAsync(0);
        expect(read).toHaveBeenCalledOnce();
        focusManager.setFocused(true);
      }
      await vi.advanceTimersByTimeAsync(0);
      expect(observer.getCurrentResult().data).toBe('via VPN');
      notify(true);
      notify(false);
      expect(isOnline()).toBe(false);
      void observer.refetch();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(observer.getCurrentResult().isPaused).toBe(true);
      expect(read).toHaveBeenCalledTimes(2);
      notify(true);
      await vi.advanceTimersByTimeAsync(0);
      expect(observer.getCurrentResult().data).toBe('reconnected');
      expect(read).toHaveBeenCalledTimes(3);
      expect(navigator.onLine).toBe(false);
    } finally {
      stop();
      connection.dispose();
      client.unmount();
    }
  },
);

it('uses the newest native state and ignores events after disposal', async () => {
  const initial = Promise.withResolvers<Status>();
  native.getStatus.mockReturnValueOnce(initial.promise);
  network = connectNetwork(vi.fn());
  notify(false);
  initial.resolve({ connected: true });
  await network?.ready;
  expect(isOnline()).toBe(false);
  network?.dispose();
  notify(true);
  await vi.advanceTimersByTimeAsync(0);
  expect(isOnline()).toBe(false);
  expect(native.remove).toHaveBeenCalledOnce();
});

it('respects a native offline launch even if the WebView is online', async () => {
  vi.stubGlobal('navigator', { onLine: true });
  native.getStatus.mockResolvedValueOnce({ connected: false });
  network = connectNetwork(vi.fn());
  await network?.ready;
  expect(isOnline()).toBe(false);
  notify(true);
  expect(isOnline()).toBe(true);
});

it.each(['getStatus', 'addListener'] as const)(
  'avoids a permanent offline state if Android %s fails',
  async (method) => {
    onlineManager.setOnline(false);
    if (method === 'addListener')
      native.getStatus.mockResolvedValueOnce({ connected: false });
    native[method].mockRejectedValueOnce(new Error('Unavailable'));
    network = connectNetwork(vi.fn());
    await network?.ready;
    expect(isOnline()).toBe(true);
  },
);

it('keeps the browser offline state and event source on the web', () => {
  native.platform = 'web';
  network = connectNetwork(vi.fn());
  expect(isOnline()).toBe(false);
  expect(native.getStatus).not.toHaveBeenCalled();
  expect(native.addListener).not.toHaveBeenCalled();
  onlineManager.setOnline(true);
  window.dispatchEvent(new Event('offline'));
  expect(isOnline()).toBe(false);
});
