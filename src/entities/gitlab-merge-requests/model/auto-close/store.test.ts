import { onlineManager } from '@tanstack/query-core';
import { observable, runInAction } from '@xmob/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import {
  type AutoCloseRule,
  AutoCloseStore,
  checkInterval,
  maxPeriod,
} from './store';

const first = {
  id: 'a',
  gitlabUrl: 'https://gitlab.example',
  gitToken: 'token-a',
};
const second = {
  ...first,
  id: 'b',
  gitToken: 'token-b',
  credentialsRevision: 'b1',
};
const period = { amount: 2, unit: 'day' } as const;
const request = vi.fn<typeof fetch>();
const flush = () => vi.advanceTimersByTimeAsync(0);
let dispose: () => void;

function setup(rules: AutoCloseRule[] = []) {
  const settings = observable({
    connections: [first, second] as GitLabConnection[],
  });
  const saved = observable({ value: rules });
  const store = new AutoCloseStore(settings, saved);
  dispose = store.start();
  return { store, settings, saved };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal(
    'fetch',
    request.mockReset().mockImplementation(async () => Response.json([])),
  );
});
afterEach(() => {
  dispose();
  onlineManager.setOnline(true);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('stays idle by default and refuses invalid durations and projects in saved settings', async () => {
  const count = vi.getTimerCount();
  const rule = {
    ...period,
    projectId: 77,
    account: JSON.stringify([first.id, first.gitlabUrl, null]),
  };
  const { store, saved } = setup([
    { ...rule, amount: -1 },
    { ...rule, amount: maxPeriod + 1 },
    { ...rule, projectId: 0 },
    { ...rule, account: 'missing' },
  ]);
  store.save(first, 0, period);
  store.save(first, 77, { ...period, amount: 0.1 });
  store.save(first, 77, { ...period, amount: 0 });
  expect(saved.value).toEqual([]);
  await vi.advanceTimersByTimeAsync(2 * checkInterval);
  expect(request).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(count);
});

it('runs on enable and startup, isolates projects and accounts, and prunes changed credentials', async () => {
  const { store, saved } = setup();
  store.save(first, 77, period);
  store.save(second, 77, { amount: 6, unit: 'hour' });
  store.save(first, 88, period);
  await flush();
  expect(request).toHaveBeenCalledTimes(3);
  const cutoff = (index: number) =>
    new URL(
      String(request.mock.calls[index][0]),
      'https://app.example',
    ).searchParams.get('created_before');
  expect(cutoff(0)).toBe(new Date(Date.now() - 48 * 3600_000).toISOString());
  expect(cutoff(1)).toBe(new Date(Date.now() - 6 * 3600_000).toISOString());
  expect(JSON.stringify(saved.value)).not.toContain('token-');
  expect(store.ruleFor(second, 88)).toBeUndefined();
  store.save(first, 77);
  dispose();
  request.mockClear();
  const restored = setup(saved.value);
  await flush();
  expect(
    request.mock.calls.map(([, init]) =>
      new Headers(init?.headers).get('PRIVATE-TOKEN'),
    ),
  ).toEqual(['token-b', 'token-a']);
  runInAction(() => {
    restored.settings.connections[1] = {
      ...second,
      credentialsRevision: 'b2',
      gitToken: 'new',
    };
  });
  await vi.advanceTimersByTimeAsync(checkInterval);
  expect(request).toHaveBeenCalledTimes(3);
  expect(String(request.mock.calls[2][0])).toContain(
    '/projects/88/merge_requests?',
  );
  runInAction(() => {
    restored.settings.connections = [];
  });
  expect(restored.saved.value).toEqual([]);
  await vi.advanceTimersByTimeAsync(checkInterval);
  expect(request).toHaveBeenCalledTimes(3);
});

it.each(['disable', 'edit', 'disconnect', 'offline', 'dispose'])(
  'cancels an in-flight check on %s and ignores late history without closing anything',
  async (action) => {
    const pending = Promise.withResolvers<Response>();
    request
      .mockResolvedValueOnce(
        Response.json([
          {
            id: 3,
            iid: 1,
            project_id: 77,
            state: 'opened',
            created_at: '2020-01-01T00:00:00Z',
          },
        ]),
      )
      .mockReturnValueOnce(pending.promise);
    const { store, settings } = setup();
    store.save(first, 77, period);
    await vi.advanceTimersByTimeAsync(checkInterval * 2);
    expect(request).toHaveBeenCalledTimes(2);
    const signal = request.mock.calls[1][1]?.signal;
    expect(signal?.aborted).toBe(false);
    if (action === 'disable') store.save(first, 77);
    if (action === 'edit') store.save(first, 77, { amount: 3, unit: 'day' });
    if (action === 'disconnect')
      runInAction(() => {
        settings.connections = [];
      });
    if (action === 'offline') onlineManager.setOnline(false);
    if (action === 'dispose') dispose();
    expect(signal?.aborted).toBe(true);
    pending.resolve(Response.json([]));
    await vi.advanceTimersByTimeAsync(checkInterval);
    expect(request.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(
      false,
    );
    expect(request).toHaveBeenCalledTimes(action === 'edit' ? 4 : 2);
  },
);

it('waits for connectivity, honors Retry-After and clears the error after a successful check', async () => {
  onlineManager.setOnline(false);
  const { store } = setup();
  store.save(first, 77, period);
  const rule = store.ruleFor(first, 77)!;
  await vi.advanceTimersByTimeAsync(checkInterval);
  expect(request).not.toHaveBeenCalled();
  request.mockResolvedValueOnce(
    new Response(null, { status: 429, headers: { 'Retry-After': '600' } }),
  );
  onlineManager.setOnline(true);
  await vi.advanceTimersByTimeAsync(599_999);
  expect(request).toHaveBeenCalledOnce();
  expect(store.lastCheck(rule)?.failed).toBe(true);
  await vi.advanceTimersByTimeAsync(1);
  expect(request).toHaveBeenCalledTimes(2);
  expect(store.lastCheck(rule)?.failed).toBe(false);
});

it('rechecks the live list after a timeout and closes an MR only after the chosen age', async () => {
  const deadline = new AbortController();
  vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(deadline.signal);
  const item = {
    id: 9,
    iid: 2,
    project_id: 77,
    state: 'opened',
    created_at: new Date(Date.now() + checkInterval - 3600_000).toISOString(),
  };
  request
    .mockImplementationOnce(
      (_, init) =>
        new Promise((_, reject) => {
          const signal = init?.signal;
          signal?.addEventListener('abort', () => reject(signal.reason));
        }),
    )
    .mockResolvedValueOnce(Response.json([item]))
    .mockResolvedValueOnce(Response.json([item]))
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json({ ...item, state: 'closed' }));
  const { store } = setup();
  store.save(first, 77, { amount: 1, unit: 'hour' });
  const rule = store.ruleFor(first, 77)!;
  deadline.abort(new DOMException('timeout', 'TimeoutError'));
  await flush();
  expect(store.lastCheck(rule)?.failed).toBe(true);
  await vi.advanceTimersByTimeAsync(checkInterval);
  expect(request).toHaveBeenCalledTimes(2);
  expect(store.lastCheck(rule)).toMatchObject({ closed: 0, failed: false });
  await vi.advanceTimersByTimeAsync(checkInterval);
  expect(store.lastCheck(rule)).toMatchObject({ closed: 1, failed: false });
  expect(request.mock.calls[4][1]?.method).toBe('PUT');
  await vi.advanceTimersByTimeAsync(checkInterval);
  expect(
    request.mock.calls.filter(([, init]) => init?.method === 'PUT'),
  ).toHaveLength(1);
});
