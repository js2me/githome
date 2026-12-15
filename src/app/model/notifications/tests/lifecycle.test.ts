import { onlineManager } from '@tanstack/query-core';
import { observable, runInAction } from 'mobx';
import { queryClient } from 'mobx-tanstack-query/preset';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NotificationStore } from '@/entities/notifications/model/store';
import {
  emptySubscription,
  type Subscription,
} from '@/entities/notifications/model/subscription';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { NotificationState } from '@/shared/lib/notifications/contracts';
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
    show: vi.fn(async () => {}),
    takePending: vi.fn(async () => []),
    remove,
  };
};
function android() {
  const remove = vi.fn(async () => {});
  const granted: NotificationState = { permission: 'granted' };
  return {
    getState: vi.fn<AndroidNotifications['getState']>(async () => granted),
    allow: vi.fn<AndroidNotifications['allow']>(async () => granted),
    show: vi.fn(async () => {}),
    settings: vi.fn(async () => {}),
    addListener: vi.fn(async () => ({ remove })),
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
  expect(api.addListener).toHaveBeenCalledOnce();
  expect(api.setFast).not.toHaveBeenCalled();
  await store.fast(true);
  expect(store.state?.fast).toBe(true);
  await store.fast(false);
  expect(api.setFast.mock.calls.map(([item]) => item.enabled)).toEqual([
    true,
    false,
  ]);
  await store.fast(true);
  await store.setEnabled(false);
  await flush();
  expect(api.sync).toHaveBeenLastCalledWith({ items: [], labels: {} });
  expect(api.remove).toHaveBeenCalledOnce();
  expect(store.projects).toHaveLength(2);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(monitor()).toHaveLength(0);
});
