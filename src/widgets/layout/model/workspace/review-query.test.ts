import { environmentManager, isServer } from '@tanstack/query-core';
import { observable, runInAction } from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  isMergeRequestNavItem,
  type MergeRequestNavItem,
} from '@/features/workspace-navigation/model/workspace-tab';
import { mergeRequestDetailKey } from '@/shared/api/gitlab/queries/merge-requests/detail-key';
import { NavTreeStore } from '@/shared/lib/navigation/nav-tree';
import { createWorkspaceReviewQuery } from './review-query';

const account = (id: string) => ({
  id,
  gitlabUrl: `https://${id}.gitlab.test`,
  gitToken: `token-${id}`,
  credentialsRevision: 'v1',
});

const tab = (connectionId: string, iid = 7): MergeRequestNavItem => ({
  id: `merge-request:${connectionId}:42:${iid}`,
  groupId: `repository:${connectionId}:42`,
  kind: 'merge-request',
  title: 'Review',
  payload: {
    connectionId,
    projectId: 42,
    projectPath: 'team/demo',
    mergeRequestIid: iid,
    lastOpenedAt: 123,
  },
});

const first = tab('first');
const second = tab('second');
const tick = () => vi.advanceTimersByTimeAsync(0);
const mockFetch = vi.fn<typeof fetch>();
let lifecycle: AbortController;

beforeEach(() => {
  lifecycle = new AbortController();
  vi.useFakeTimers();
  environmentManager.setIsServer(() => false);
  const storage = new Map<string, string>();
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  vi.stubGlobal('fetch', mockFetch.mockReset());
});

afterEach(() => {
  lifecycle.abort();
  queryClient.clear();
  environmentManager.setIsServer(() => isServer);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function setup() {
  const settings = observable({
    connections: [account('first'), account('second')],
  });
  const navTree = new NavTreeStore();
  navTree.upsertItem(first);
  navTree.upsertItem(second);
  const open = observable.box(false);
  const show = async (value: boolean) => {
    runInAction(() => open.set(value));
    await tick();
  };
  const slowProject = Promise.withResolvers<void>();
  const slowApproval = Promise.withResolvers<void>();
  const server = { fail: false, merged: true };
  mockFetch.mockImplementation(async (url, init) => {
    if (server.fail) throw new TypeError('Offline');
    const token = new Headers(init?.headers).get('PRIVATE-TOKEN');
    if (token === 'token-second') await slowProject.promise;
    if (String(url).endsWith('/approvals')) {
      await slowApproval.promise;
      return Response.json({
        approved_by: server.merged ? [{ user: { id: 1 } }] : [],
        approvals_left: 0,
      });
    }
    const { variables } = JSON.parse(String(init?.body));
    const nodes = variables.iids.map((iid: string) => ({
      iid,
      state:
        token === 'token-second'
          ? 'closed'
          : server.merged
            ? 'merged'
            : 'opened',
      draft: false,
      resolvableDiscussionsCount: server.merged ? 3 : 0,
      resolvedDiscussionsCount: server.merged ? 1 : 0,
    }));
    return Response.json({ data: { project: { mergeRequests: { nodes } } } });
  });
  const reviewFor = createWorkspaceReviewQuery(
    { navTree, settings },
    lifecycle.signal,
    () => open.get(),
  );
  const states = () =>
    navTree.items
      .filter(isMergeRequestNavItem)
      .map((item) => item.payload.status?.state);
  return {
    navTree,
    reviewFor,
    settings,
    show,
    states,
    server,
    slowProject,
    slowApproval,
  };
}

it('refreshes saved colors per account without waiting for other projects or approvals', async () => {
  const { show, states, slowApproval, slowProject, reviewFor, navTree } =
    setup();
  expect(mockFetch).not.toHaveBeenCalled();
  await show(true);
  expect(states()).toEqual(['merged', undefined]);
  expect(reviewFor(first)?.approval).toBeUndefined();
  slowApproval.resolve();
  slowProject.resolve();
  await tick();
  expect(states()).toEqual(['merged', 'closed']);
  expect(reviewFor(first)?.approval?.approved).toBe(true);
  expect(reviewFor(first)?.discussions).toEqual({ total: 3, resolved: 1 });
  expect(mockFetch).toHaveBeenCalledTimes(4);
  expect(navTree.items).toMatchObject([first, second]);
  expect(new NavTreeStore().items).toEqual(navTree.items);
});

it('pauses polling while closed, keeps results on errors and accepts new zero counts', async () => {
  const { show, states, reviewFor, slowProject, slowApproval, server } =
    setup();
  slowApproval.resolve();
  slowProject.resolve();
  await show(true);
  await show(false);
  await vi.advanceTimersByTimeAsync(120_000);
  expect(mockFetch).toHaveBeenCalledTimes(4);
  const saved = reviewFor(first);
  server.fail = true;
  await show(true);
  expect(reviewFor(first)).toEqual(saved);
  server.fail = false;
  server.merged = false;
  await vi.advanceTimersByTimeAsync(60_000);
  expect(states()).toEqual(['opened', 'closed']);
  expect(reviewFor(first)?.discussions?.total).toBe(0);
  expect(reviewFor(first)?.approval?.count).toBe(0);
});

it('keeps existing badges when tabs change but drops them when credentials change', async () => {
  const { show, navTree, settings, reviewFor, slowApproval, slowProject } =
    setup();
  slowApproval.resolve();
  await show(true);
  navTree.removeItem(second.id);
  slowProject.resolve();
  await tick();
  expect(navTree.items).toHaveLength(1);
  expect(reviewFor(second)).toBeUndefined();
  await show(false);
  navTree.upsertItem(tab('first', 8));
  expect(reviewFor(first)?.discussions?.total).toBe(3);
  runInAction(() => {
    settings.connections[0].credentialsRevision = 'v2';
  });
  expect(reviewFor(first)?.discussions).toBeUndefined();
  const keys = queryClient
    .getQueryCache()
    .getAll()
    .map((q) => q.queryKey);
  expect(JSON.stringify(keys)).not.toContain('token-');
  lifecycle.abort();
  mockFetch.mockClear();
  await show(true);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(mockFetch).not.toHaveBeenCalled();
});

it('does not overwrite a more recent MR update with an older batch', async () => {
  const { show, settings, states, navTree, slowApproval, slowProject } =
    setup();
  slowApproval.resolve();
  await show(true);
  await vi.advanceTimersByTimeAsync(5);
  queryClient.setQueryData(
    mergeRequestDetailKey(settings.connections[1], 42, 7),
    { state: 'opened' },
  );
  navTree.upsertItem({
    ...second,
    payload: { ...second.payload, status: { state: 'opened' } },
  });
  slowProject.resolve();
  await tick();
  expect(states()).toEqual(['merged', 'opened']);
});
