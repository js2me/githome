import { focusManager, onlineManager } from '@tanstack/query-core';
import { observable, runInAction } from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NotificationStore } from '@/entities/notifications/model/store';
import {
  type CiRule,
  emptySubscription,
  type Subscription,
} from '@/entities/notifications/model/subscription';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type {
  DesktopNotifications,
  NotificationState,
} from '@/shared/lib/notifications/contracts';
import type {
  AndroidNotifications,
  NotificationPlatform,
} from '@/shared/lib/notifications/platform';
import { connectNotifications } from '../connect';
import { openNotification } from '../navigation';

vi.mock('@/widgets/layout/model/vm', () => ({ LayoutVM: class {} }));

const first = {
  id: 'a',
  gitlabUrl: 'https://one.example',
  gitToken: 'token-a',
};
const second = {
  ...first,
  id: 'b',
  gitToken: 'token-b',
  credentialsRevision: 'b1',
};
const project: Subscription = {
  ...emptySubscription(first, 6, 'a/name'),
  events: ['opened'],
};
const ci: Subscription = {
  ...emptySubscription(second, 6, 'b/name'),
  rules: [{ id: 'one', source: 'all', ref: '', job: '', events: ['changed'] }],
};
const fetchMock = vi.fn<typeof fetch>();
const running = { id: 12, status: 'running', ref: 'main' };
const response = (data: unknown) => new Response(JSON.stringify(data));
const flush = () => vi.advanceTimersByTimeAsync(0);
const monitor = () =>
  queryClient.getQueryCache().findAll({ queryKey: ['notification-monitor'] });
const refresh = () =>
  queryClient.refetchQueries({ queryKey: ['notification-monitor'] });
const desktop = () => {
  const remove = vi.fn();
  return {
    getState: vi.fn(async () => ({ permission: 'available' }) as const),
    subscribe: vi.fn(() => remove),
    clear: vi.fn(async () => {}),
    show: vi.fn<DesktopNotifications['show']>(async () => {}),
    takePending: vi.fn(async () => []),
    remove,
  };
};
function android() {
  const remove = vi.fn(async () => {});
  const granted: NotificationState = { permission: 'granted' };
  return {
    getState: vi.fn<AndroidNotifications['getState']>(async () => granted),
    check: vi.fn(async () => {}),
    allow: vi.fn<AndroidNotifications['allow']>(async () => granted),
    show: vi.fn(async () => {}),
    settings: vi.fn(async () => {}),
    addListener: vi.fn<AndroidNotifications['addListener']>(async () => ({
      remove,
    })),
    remove,
    setFast: vi.fn<AndroidNotifications['setFast']>(async ({ enabled }) => ({
      ...granted,
      fast: enabled,
    })),
    sync: vi.fn<AndroidNotifications['sync']>(async () => granted),
  };
}

let dispose: (() => void) | undefined;
function setup(
  platform: NotificationPlatform,
  projects: Subscription[] = [],
  enabled = false,
) {
  const settings = observable({
    connections: [first, second] as GitLabConnection[],
  });
  const saved = observable({ value: { enabled, projects } });
  const store = new NotificationStore(settings, platform, saved);
  const requests = { open: vi.fn(), rememberReviewPosition: vi.fn() };
  const pipelines = { open: vi.fn() };
  const close = vi.fn();
  const workspace = {
    stores: {
      settings,
      notifications: store,
      viewModels: { get: () => ({ appSettings: { close } }) },
    },
    routes: { pipelines },
    navigation: { mergeRequests: requests },
  } as unknown as Workspace;
  dispose = connectNotifications(workspace);
  return { workspace, store, saved, settings, requests, pipelines, close };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', fetchMock.mockReset());
  queryClient.mount();
});
afterEach(() => {
  dispose?.();
  dispose = undefined;
  queryClient.clear();
  queryClient.unmount();
  onlineManager.setOnline(true);
  focusManager.setFocused(undefined);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('keeps zero requests, observers, intervals or click handlers while disabled, including after saving rules', async () => {
  const api = desktop();
  const beforeTimers = vi.getTimerCount();
  const { store, saved } = setup({ kind: 'desktop', api }, [project]);
  store.save(ci);
  await store.test();
  await vi.advanceTimersByTimeAsync(3600_000);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(monitor()).toHaveLength(0);
  expect(vi.getTimerCount()).toBe(beforeTimers);
  expect(api.subscribe).not.toHaveBeenCalled();
  expect(api.getState).not.toHaveBeenCalled();
  expect(api.show).not.toHaveBeenCalled();
  expect(store.watches).toEqual([]);
  expect(saved.value.projects).toHaveLength(2);
  expect(JSON.stringify(saved.value)).not.toContain('token-');
});

it('enabling without rules permits a test but never starts background work', async () => {
  const api = desktop();
  const { store } = setup({ kind: 'desktop', api });
  await store.setEnabled(true);
  await store.test();
  expect(api.show).toHaveBeenCalledExactlyOnceWith({
    title: 'GitHome',
    body: expect.any(String),
  });
  expect(monitor()).toHaveLength(0);
  expect(api.subscribe).not.toHaveBeenCalled();
  expect(fetchMock).not.toHaveBeenCalled();
});

it('aborts requests immediately on disable, ignores late replies and re-baselines retained rules', async () => {
  const api = desktop();
  const { store } = setup({ kind: 'desktop', api }, [ci]);
  fetchMock.mockResolvedValueOnce(response([running]));
  await store.setEnabled(true);
  await flush();
  expect(monitor().map((q) => q.getObserversCount())).toEqual([1]);
  expect(api.subscribe).toHaveBeenCalledOnce();
  expect(fetchMock).toHaveBeenCalledOnce();
  expect(String(fetchMock.mock.calls[0][0])).toContain(
    '/projects/6/pipelines?',
  );
  const deferred = Promise.withResolvers<Response>();
  fetchMock.mockReturnValueOnce(deferred.promise);
  const pending = refresh();
  const signal = fetchMock.mock.calls[1][1]?.signal;
  expect(signal?.aborted).toBe(false);
  await store.setEnabled(false);
  expect(signal?.aborted).toBe(true);
  expect(api.remove).toHaveBeenCalledOnce();
  expect(api.clear).toHaveBeenCalledOnce();
  expect(monitor()).toEqual([]);
  const failed = { ...running, status: 'failed' };
  deferred.resolve(response([failed]));
  await pending;
  await flush();
  expect(api.show).not.toHaveBeenCalled();
  expect(store.projects).toHaveLength(1);
  fetchMock.mockResolvedValueOnce(response([failed]));
  await store.setEnabled(true);
  await flush();
  expect(api.show).not.toHaveBeenCalled();
  fetchMock.mockResolvedValueOnce(response([running]));
  await refresh();
  expect(api.show).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      target: expect.objectContaining({
        connectionId: 'b',
        revision: 'b1',
        projectId: 6,
        pipelineId: 12,
      }),
    }),
  );
  store.save({ ...ci, rules: [] });
  await flush();
  expect(monitor()).toEqual([]);
  expect(api.remove).toHaveBeenCalledTimes(2);
});

it('keeps all tags in one project independent from a pattern and an exact tag in another', async () => {
  const api = desktop();
  const rule: CiRule = { ...ci.rules[0], events: ['started'] };
  const firstProject: Subscription = {
    ...ci,
    rules: [{ ...rule, source: 'allTags' }],
  };
  const other: Subscription = {
    ...ci,
    projectId: 7,
    path: 'b/other',
    rules: [
      { ...rule, source: 'tagPattern', ref: 'release-*' },
      { ...rule, id: 'two', source: 'tag', ref: 'stable' },
    ],
  };
  const { store, saved } = setup({ kind: 'desktop', api }, [firstProject]);
  store.save(other);
  fetchMock.mockImplementation(async () => response([]));
  await store.setEnabled(true);
  await flush();
  const data = ['release-1', 'nightly', 'stable'].map((ref, id) => ({
    ...running,
    id: id + 1,
    tag: true,
    ref,
  }));
  fetchMock.mockImplementation(async () => response(data));
  await refresh();
  await refresh();
  const deliveries = api.show.mock.calls.map(([{ target }]) => [
    target?.projectId,
    target?.pipelineId,
  ]);
  expect(deliveries.sort()).toEqual([
    [6, 1],
    [6, 2],
    [6, 3],
    [7, 1],
    [7, 3],
  ]);
  store.save({ ...other, rules: [] });
  expect(saved.value.projects).toEqual([firstProject]);
});

it('isolates accounts on the same host, prunes rotated credentials and stops removed subscriptions', async () => {
  const api = desktop();
  fetchMock.mockImplementation(async () => response([]));
  const { settings, store, saved } = setup(
    { kind: 'desktop', api },
    [project, ci],
    true,
  );
  await flush();
  expect(monitor()).toHaveLength(2);
  expect(
    fetchMock.mock.calls.map(([, options]) =>
      new Headers(options?.headers).get('PRIVATE-TOKEN'),
    ),
  ).toEqual(['token-a', 'token-b']);
  runInAction(() => {
    settings.connections[1] = {
      ...second,
      credentialsRevision: 'b2',
      gitToken: 'rotated',
    };
  });
  expect(monitor()).toHaveLength(1);
  expect(store.projects.map((x) => x.connectionId)).toEqual(['a']);
  expect(saved.value.projects).toHaveLength(1);
  runInAction(() => {
    settings.connections = [];
  });
  expect(monitor()).toHaveLength(0);
  expect(store.projects).toEqual([]);
  expect(api.remove).toHaveBeenCalledOnce();
});

it('honors Retry-After and keeps the last successful snapshot through a network outage', async () => {
  const api = desktop();
  fetchMock.mockResolvedValueOnce(response([running]));
  const { store } = setup({ kind: 'desktop', api }, [ci], true);
  await flush();
  fetchMock.mockResolvedValueOnce(
    new Response(null, { status: 429, headers: { 'Retry-After': '120' } }),
  );
  await refresh();
  expect(store.failures.size).toBe(1);
  await vi.advanceTimersByTimeAsync(61_000);
  await refresh();
  expect(fetchMock).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(60_000);
  fetchMock.mockRejectedValueOnce(new TypeError('offline'));
  await refresh();
  expect(store.failures.size).toBe(1);
  fetchMock.mockResolvedValueOnce(
    response([{ ...running, status: 'success' }]),
  );
  await refresh();
  expect(store.failures.size).toBe(0);
  expect(api.show).toHaveBeenCalledOnce();
});

it.each([403, 404, 429, 500, 'offline', 'invalid'] as const)(
  'delivers pipeline events even when a commit read fails with %s',
  async (failure) => {
    const api = desktop();
    const run = {
      ...running,
      ref: 'refs/merge-requests/4/head',
      sha: 'a'.repeat(40),
    };
    fetchMock.mockResolvedValueOnce(response([run]));
    const { store } = setup({ kind: 'desktop', api }, [ci], true);
    await flush();
    const failed = { ...run, status: 'failed' };
    fetchMock.mockResolvedValueOnce(response([failed]));
    if (failure === 'offline')
      fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    else if (failure === 'invalid')
      fetchMock.mockResolvedValueOnce(new Response('invalid'));
    else
      fetchMock.mockResolvedValueOnce(
        new Response(null, {
          status: failure,
          headers: { 'Retry-After': '120' },
        }),
      );
    await refresh();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[2][0])).toContain(
      `/projects/6/repository/commits/${run.sha}?stats=false`,
    );
    expect(api.show).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        title: expect.stringContaining('name !4'),
        body: 'b/name #12',
      }),
    );
    fetchMock.mockResolvedValueOnce(response([failed]));
    await refresh();
    expect(fetchMock).toHaveBeenCalledTimes(failure === 429 ? 3 : 4);
    expect(api.show).toHaveBeenCalledOnce();
    expect(store.failures.size).toBe(0);
  },
);

it('shares a rate limit between projects of one account while another account keeps polling', async () => {
  const api = desktop();
  const sibling = { ...project, projectId: 8, path: 'a/other' };
  fetchMock.mockImplementation(async () => response([]));
  fetchMock.mockResolvedValueOnce(
    new Response(null, { status: 429, headers: { 'Retry-After': '120' } }),
  );
  setup({ kind: 'desktop', api }, [project, sibling, ci], true);
  await flush();
  expect(monitor()).toHaveLength(3);
  fetchMock.mockClear();
  await refresh();
  expect(fetchMock).toHaveBeenCalledOnce();
  expect(
    new Headers(fetchMock.mock.calls[0][1]?.headers).get('PRIVATE-TOKEN'),
  ).toBe('token-b');
  await vi.advanceTimersByTimeAsync(120_000);
  fetchMock.mockClear();
  await refresh();
  expect(fetchMock).toHaveBeenCalledTimes(3);
});

it('navigates to MR, pipeline and job only in the subscribed account and credential revision', async () => {
  const api = desktop();
  const { workspace, store, requests, pipelines, close } = setup(
    { kind: 'desktop', api },
    [project, ci],
  );
  const target = {
    connectionId: 'b',
    revision: 'b1',
    projectId: 6,
    pipelineId: 12,
  };
  openNotification(workspace, target);
  expect(pipelines.open).not.toHaveBeenCalled();
  fetchMock.mockImplementation(async () => response([]));
  await store.setEnabled(true);
  openNotification(workspace, { ...target, revision: 'old' });
  openNotification(workspace, { ...target, projectId: 55 });
  openNotification(workspace, { ...target, iid: 1 });
  openNotification(workspace, { ...target, jobId: -2 });
  openNotification(workspace, {
    ...target,
    pipelineId: 'https://invalid.example',
  });
  expect(pipelines.open).not.toHaveBeenCalled();
  expect(requests.open).not.toHaveBeenCalled();
  openNotification(workspace, target);
  openNotification(workspace, { ...target, jobId: 57 });
  expect(pipelines.open).toHaveBeenCalledTimes(2);
  expect(pipelines.open).toHaveBeenLastCalledWith(
    { projectId: '6' },
    { mergeQuery: false, query: { account: 'b', pipeline: '12', job: '57' } },
  );
  openNotification(workspace, {
    connectionId: 'a',
    revision: '',
    projectId: 6,
    iid: 17,
  });
  expect(requests.open).toHaveBeenCalledWith(
    'a',
    { id: 6, path_with_namespace: 'a/name' },
    17,
    '!17',
  );
  expect(close).toHaveBeenCalledTimes(3);
});

it('never starts an Android reader on denial or after a delayed permission result', async () => {
  const api = android();
  api.allow.mockResolvedValueOnce({ permission: 'denied' });
  const { store } = setup({ kind: 'android', api }, [ci]);
  await flush();
  expect(api.sync).not.toHaveBeenCalled();
  await store.setEnabled(true);
  expect(store.state?.permission).toBe('denied');
  expect(store.enabled).toBe(false);
  const deferred = Promise.withResolvers<NotificationState>();
  api.allow.mockReturnValueOnce(deferred.promise);
  const pending = store.setEnabled(true);
  await store.setEnabled(false);
  deferred.resolve({ permission: 'granted' });
  await pending;
  await store.fast(true);
  expect(store.enabled).toBe(false);
  expect(api.sync.mock.calls.flatMap(([value]) => value.items)).toHaveLength(0);
  expect(api.addListener).not.toHaveBeenCalled();
  expect(api.setFast).not.toHaveBeenCalled();
  expect(monitor()).toHaveLength(0);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});

it('checks Android subscriptions while visible, on resume and on reconnect only while enabled', async () => {
  const api = android();
  const { store } = setup({ kind: 'android', api }, [ci], true);
  await flush();
  expect(api.sync).toHaveBeenCalledOnce();
  expect(api.check).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(api.check).toHaveBeenCalledOnce();
  focusManager.setFocused(false);
  await vi.advanceTimersByTimeAsync(180_000);
  onlineManager.setOnline(false);
  onlineManager.setOnline(true);
  expect(api.check).toHaveBeenCalledOnce();
  focusManager.setFocused(true);
  expect(api.check).toHaveBeenCalledTimes(2);
  onlineManager.setOnline(false);
  await vi.advanceTimersByTimeAsync(180_000);
  expect(api.check).toHaveBeenCalledTimes(2);
  onlineManager.setOnline(true);
  expect(api.check).toHaveBeenCalledTimes(3);
  await store.setEnabled(false);
  focusManager.setFocused(false);
  focusManager.setFocused(true);
  await vi.advanceTimersByTimeAsync(180_000);
  expect(api.check).toHaveBeenCalledTimes(3);
  expect(fetchMock).not.toHaveBeenCalled();
});

it('retries a failed registration when the Android app returns to the foreground', async () => {
  const api = android();
  api.sync.mockRejectedValueOnce(new Error('interrupted'));
  const { store } = setup({ kind: 'android', api }, [ci], true);
  await flush();
  expect(store.syncError).toBe(true);
  focusManager.setFocused(false);
  focusManager.setFocused(true);
  await flush();
  expect(store.syncError).toBe(false);
  expect(api.sync).toHaveBeenCalledTimes(2);
  expect(api.check).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(api.check).toHaveBeenCalledOnce();
});

it('retries interrupted native cleanup on launch and does no more work once it succeeds', async () => {
  const key = 'githome:android-notification-registration';
  const saved = new Map([[key, 'true']]);
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', {
    getItem: (name: string) => saved.get(name) ?? null,
    removeItem: (name: string) => saved.delete(name),
  });
  const api = android();
  api.sync.mockRejectedValueOnce(new Error('interrupted'));
  const platform = { kind: 'android', api } as const;
  const { store } = setup(platform, [ci]);
  await flush();
  expect(store.syncError).toBe(true);
  expect(saved.has(key)).toBe(true);
  dispose?.();
  setup(platform, [ci]);
  await flush();
  expect(saved.has(key)).toBe(false);
  dispose?.();
  setup(platform, [ci]);
  await flush();
  expect(api.sync.mock.calls).toEqual([
    [{ items: [], labels: {} }],
    [{ items: [], labels: {} }],
  ]);
  expect(api.getState).not.toHaveBeenCalled();
  expect(api.addListener).not.toHaveBeenCalled();
  expect(api.setFast).not.toHaveBeenCalled();
  expect(fetchMock).not.toHaveBeenCalled();
});

it('keeps periodic Android checks when only the foreground service channel is blocked', async () => {
  const api = android();
  const { store } = setup({ kind: 'android', api }, [ci], true);
  await flush();
  api.getState.mockResolvedValueOnce({
    permission: 'granted',
    fastBlocked: true,
  });
  await store.refresh();
  await store.fast(true);
  expect(store.watches).toHaveLength(1);
  expect(api.sync).toHaveBeenCalledOnce();
  expect(api.setFast).not.toHaveBeenCalled();
  await store.settingsPage();
  expect(api.settings).toHaveBeenCalledOnce();
  await store.refresh();
  await store.fast(true);
  expect(api.setFast).toHaveBeenCalledExactlyOnceWith({ enabled: true });
  await store.setEnabled(false);
  await flush();
});

it('syncs Android periodic checks, switches fast mode and clears native accounts when switched off', async () => {
  const api = android();
  const { store } = setup({ kind: 'android', api }, [project, ci]);
  await flush();
  await store.setEnabled(true);
  await flush();
  const options = api.sync.mock.calls.at(-1)?.[0];
  expect(options?.items.map((item) => item.token)).toEqual([
    'token-a',
    'token-b',
  ]);
  expect(options?.labels.stop).toBeTruthy();
  expect(api.addListener.mock.calls.map(([name]) => name)).toEqual([
    'open',
    'fastStopped',
  ]);
  expect(api.setFast).not.toHaveBeenCalled();
  await store.fast(true);
  expect(store.state?.fast).toBe(true);
  await store.fast(false);
  expect(api.setFast.mock.calls.map(([item]) => item.enabled)).toEqual([
    true,
    false,
  ]);
  await store.fast(true);
  const stopped = api.addListener.mock.calls[1];
  if (stopped[0] !== 'fastStopped') throw new Error('Missing service listener');
  stopped[1]();
  await flush();
  expect(store.state?.fast).toBeFalsy();
  expect(store.watches).toHaveLength(2);
  await store.fast(true);
  await store.setEnabled(false);
  await flush();
  expect(api.sync).toHaveBeenLastCalledWith({ items: [], labels: {} });
  expect(api.remove).toHaveBeenCalledTimes(2);
  api.getState.mockClear();
  stopped[1]();
  expect(api.getState).not.toHaveBeenCalled();
  expect(store.projects).toHaveLength(2);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(monitor()).toHaveLength(0);
});
