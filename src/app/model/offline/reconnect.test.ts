import {
  focusManager,
  onlineManager,
  QueryClient,
  QueryObserver,
} from '@tanstack/query-core';
import { expect, it, vi } from 'vitest';
import { watchConnection } from './reconnect';

it('recovers active reads across a proxy outage and refreshes fresh data on reconnect', async () => {
  vi.useFakeTimers();
  const client = new QueryClient();
  const connection = watchConnection(client);
  client.mount();
  const account = {
    id: 'account',
    gitlabUrl: 'https://gitlab.example',
    gitToken: 'secret',
  };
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
    expect(connection.hasFailedReads(account)).toBe(true);
    expect(connection.hasFailedReads({ ...account, id: 'other' })).toBe(false);
    expect(
      connection.hasFailedReads({ ...account, credentialsRevision: 'rotated' }),
    ).toBe(false);
    expect(onlineManager.isOnline()).toBe(true);
    focusManager.setFocused(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetch).toHaveBeenCalledOnce();
    focusManager.setFocused(true);
    await vi.advanceTimersByTimeAsync(30000);
    expect(observer.getCurrentResult().data).toBe('new');
    expect(connection.hasFailedReads(account)).toBe(false);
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
    connection.dispose();
    onlineManager.setOnline(true);
    focusManager.setFocused(undefined);
    vi.useRealTimers();
  }
});

it('drops inactive failures and never retries a permission error', async () => {
  vi.useFakeTimers();
  const client = new QueryClient();
  const connection = watchConnection(client);
  const account = {
    id: 'user',
    gitlabUrl: 'https://example.com',
    gitToken: 'secret',
  };
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(Object.assign(new Error(), { status: 403 }))
    .mockRejectedValueOnce(new TypeError('Failed to fetch'));
  const observer = new QueryObserver(client, {
    queryKey: [
      'gitlab-rest',
      account.id,
      account.gitlabUrl,
      null,
      '/projects/42',
    ],
    queryFn: fetch,
    retry: false,
  });
  const dispose = observer.subscribe(() => {});
  try {
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetch).toHaveBeenCalledOnce();
    expect(connection.hasFailedReads(account)).toBe(false);
    await observer.refetch();
    expect(connection.hasFailedReads(account)).toBe(true);
    dispose();
    expect(connection.hasFailedReads(account)).toBe(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetch).toHaveBeenCalledTimes(2);
  } finally {
    dispose();
    connection.dispose();
    vi.useRealTimers();
  }
});
