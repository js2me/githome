import {
  onlineManager,
  QueryClient,
  QueryObserver,
} from '@tanstack/query-core';
import { expect, it, vi } from 'vitest';
import { watchConnection } from './reconnect';

it('recovers active reads across a proxy outage and refreshes fresh data on reconnect', async () => {
  vi.useFakeTimers();
  const client = new QueryClient();
  const stop = watchConnection(client);
  client.mount();
  const key = [
    'merge-request-detail',
    'account',
    'https://gitlab.example',
    null,
    1,
    2,
  ];
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(Object.assign(new Error(), { status: 502 }))
    .mockResolvedValueOnce('new')
    .mockResolvedValue('latest');
  client.setQueryData(key, 'saved');
  const observer = new QueryObserver(client, {
    queryKey: key,
    queryFn: fetch,
    retry: false,
    staleTime: Infinity,
  });
  const dispose = observer.subscribe(() => {});
  try {
    await observer.refetch();
    expect(observer.getCurrentResult().data).toBe('saved');
    await vi.advanceTimersByTimeAsync(30000);
    expect(observer.getCurrentResult().data).toBe('new');
    onlineManager.setOnline(false);
    await vi.advanceTimersByTimeAsync(60000);
    expect(fetch).toHaveBeenCalledTimes(2);
    onlineManager.setOnline(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(observer.getCurrentResult().data).toBe('latest');
    expect(fetch).toHaveBeenCalledTimes(3);
  } finally {
    dispose();
    client.unmount();
    stop();
    onlineManager.setOnline(true);
    vi.useRealTimers();
  }
});
