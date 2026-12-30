import {
  environmentManager,
  isServer,
  onlineManager,
} from '@tanstack/query-core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createGroupOverviewQuery } from '../groups';
import {
  createAccountProjectCountQuery,
  createAccountProjectsQuery,
  createProjectQuery,
} from '../projects';
import {
  fetchCachedProject,
  gitlabProjectKey,
  refreshProjectDirectory,
} from './cache';

const minute = 60_000;
const connection = {
  id: 'account',
  gitlabUrl: 'https://gitlab.example',
  gitToken: 'test-private-token',
};
const project = {
  id: 20,
  name: 'Example',
  path_with_namespace: 'group/example',
  web_url: 'https://gitlab.example/group/example',
};
const controllers: AbortController[] = [];
const createLifecycle = () => {
  const controller = new AbortController();
  controllers.push(controller);
  return controller;
};
const globals = { stores: { settings: { activeConnection: connection } } };

beforeEach(() => {
  environmentManager.setIsServer(() => false);
  vi.useFakeTimers();
});

afterEach(() => {
  for (const controller of controllers.splice(0)) controller.abort();
  queryClient.clear();
  onlineManager.setOnline(true);
  environmentManager.setIsServer(() => isServer);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('keeps loaded project pages and their count across navigation for an hour', async () => {
  const fetch = vi.fn(async (input: string) => {
    const url = new URL(input, connection.gitlabUrl);
    expect(url.searchParams.get('starred')).toBe('true');
    const secondPage = url.searchParams.get('page') === '2';
    const countOnly = url.searchParams.get('per_page') === '1';
    return Response.json([secondPage ? { ...project, id: 21 } : project], {
      headers: {
        'X-Total': '2',
        'X-Next-Page': !secondPage && !countOnly ? '2' : '',
      },
    });
  });
  vi.stubGlobal('fetch', fetch);
  const mount = () => {
    const lifecycle = createLifecycle();
    const options = { globals, abortSignal: lifecycle.signal };
    return {
      lifecycle,
      list: createAccountProjectsQuery({
        ...options,
        params: () => ({ tab: 'starred', perPage: 50, userId: null }),
      }),
      count: createAccountProjectCountQuery({
        ...options,
        params: () => ({ tab: 'starred', perPage: 1, userId: null }),
      }),
    };
  };

  const first = mount();
  await vi.waitFor(() => {
    expect(first.count.data?.total).toBe(2);
    expect(first.list.hasNextPage).toBe(true);
  });
  await first.list.fetchNextPage();
  first.lifecycle.abort();

  await vi.advanceTimersByTimeAsync(59 * minute);
  const reopened = mount();
  expect(
    reopened.list.data?.pages.flatMap(({ items }) => items.map(({ id }) => id)),
  ).toEqual([20, 21]);
  expect(reopened.count.data?.total).toBe(2);
  onlineManager.setOnline(false);
  onlineManager.setOnline(true);
  await vi.advanceTimersByTimeAsync(0);
  expect(fetch).toHaveBeenCalledTimes(3);
  reopened.lifecycle.abort();

  await vi.advanceTimersByTimeAsync(2 * minute);
  const expired = mount();
  await vi.waitFor(() => {
    expect(expired.list.isFetching || expired.count.isFetching).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(6);
  });
});

it('refreshes a still loading directory after a write without touching a different account', async () => {
  const stale = Promise.withResolvers<Response>();
  const other = Promise.withResolvers<Response>();
  const fetch = vi
    .fn()
    .mockReturnValueOnce(stale.promise)
    .mockReturnValueOnce(other.promise)
    .mockResolvedValueOnce(Response.json([project]));
  vi.stubGlobal('fetch', fetch);
  const mount = (id: string) =>
    createAccountProjectsQuery({
      globals: {
        stores: { settings: { activeConnection: { ...connection, id } } },
      },
      abortSignal: createLifecycle().signal,
      params: () => ({ tab: 'member', perPage: 50, userId: null }),
    });

  const account = mount(connection.id);
  const second = mount('other');
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  refreshProjectDirectory(connection);
  stale.resolve(Response.json([]));
  other.resolve(Response.json([{ ...project, id: 50 }]));
  await vi.waitFor(() => {
    expect(account.data?.pages[0].items).toEqual([project]);
    expect(second.data?.pages[0].items[0].id).toBe(50);
  });
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
  expect(fetch.mock.calls[1][1].signal.aborted).toBe(false);
});

it('refreshes a child group after a parent restore even with an hour of fresh cached data', async () => {
  let deleting = true;
  const child = { id: 72, full_path: 'team/child', name: 'Child' };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.endsWith('/api/graphql'))
        return Response.json({
          data: {
            subject: {
              id: 'gid://gitlab/Group/72',
              markedForDeletion: deleting,
              isSelfDeletionScheduled: false,
              isSelfDeletionInProgress: false,
              userPermissions: { createProject: true },
            },
          },
        });
      if (url.includes('/groups/team%2Fchild')) return Response.json(child);
      return Response.json([]);
    }),
  );
  const overview = createGroupOverviewQuery({
    globals,
    abortSignal: createLifecycle().signal,
    params: () => ({ groupPath: child.full_path }),
    queryOptions: { staleTime: 60 * minute },
  });
  await vi.waitFor(() =>
    expect(overview.data?.access.parentDeletion).toBe(true),
  );
  deleting = false;
  refreshProjectDirectory(connection);
  await vi.waitFor(() => {
    expect(overview.data?.access.createProject).toBe(true);
    expect(overview.data?.access.parentDeletion).toBeUndefined();
  });
});

it('shares a project loaded by path with its ID and reloads it after the hour', async () => {
  const fetch = vi.fn(async () => Response.json(project));
  vi.stubGlobal('fetch', fetch);
  const { signal } = createLifecycle();

  await fetchCachedProject(connection, project.path_with_namespace, signal);
  await vi.advanceTimersByTimeAsync(59 * minute);

  const page = createLifecycle();
  const details = createProjectQuery({
    globals,
    abortSignal: page.signal,
    params: () => ({ projectId: project.id }),
  });
  expect(details.data).toEqual(project);
  expect(fetch).toHaveBeenCalledOnce();
  page.abort();

  await vi.advanceTimersByTimeAsync(2 * minute);
  await fetchCachedProject(connection, project.id, signal);
  expect(fetch).toHaveBeenCalledTimes(2);

  await vi.advanceTimersByTimeAsync(59 * minute);
  expect(
    queryClient.getQueryData(gitlabProjectKey(connection, project.id)),
  ).toEqual(project);
  await vi.advanceTimersByTimeAsync(minute);
  expect(
    queryClient.getQueryData(gitlabProjectKey(connection, project.id)),
  ).toBeUndefined();
});

it('isolates cached project details by account and credential revision', async () => {
  const fetch = vi.fn(async (_input: string, init: RequestInit) =>
    Response.json({
      ...project,
      name: new Headers(init.headers).get('PRIVATE-TOKEN'),
    }),
  );
  vi.stubGlobal('fetch', fetch);
  const { signal } = createLifecycle();
  const second = { ...connection, id: 'second', gitToken: 'second-token' };
  const rotated = {
    ...connection,
    credentialsRevision: 'rotated',
    gitToken: 'rotated-token',
  };

  for (const account of [connection, second, rotated, connection]) {
    await expect(
      fetchCachedProject(account, project.id, signal),
    ).resolves.toMatchObject({ name: account.gitToken });
  }
  expect(fetch).toHaveBeenCalledTimes(3);
  const keys = JSON.stringify(
    queryClient
      .getQueryCache()
      .getAll()
      .map(({ queryKey }) => queryKey),
  );
  for (const account of [connection, second, rotated]) {
    expect(keys).not.toContain(account.gitToken);
  }
});

it('uses stale project data on a proxy outage without renewing it or hiding a permission error', async () => {
  const key = gitlabProjectKey(connection, project.id);
  const updatedAt = Date.now() - 61 * minute;
  queryClient.setQueryData(key, project, { updatedAt });
  const { signal } = createLifecycle();
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 502 }))
    .mockResolvedValueOnce(new Response(null, { status: 403 }));
  vi.stubGlobal('fetch', fetch);
  await expect(
    fetchCachedProject(connection, project.id, signal),
  ).resolves.toEqual(project);
  expect(queryClient.getQueryState(key)?.dataUpdatedAt).toBe(updatedAt);
  await expect(
    fetchCachedProject(connection, project.id, signal),
  ).rejects.toMatchObject({ status: 403 });
});

it('finishes offline lookups for both cached and unknown projects without waiting for reconnect', async () => {
  const { signal } = createLifecycle();
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  onlineManager.setOnline(false);
  queryClient.setQueryData(gitlabProjectKey(connection, project.id), project);
  await expect(
    fetchCachedProject(connection, project.id, signal),
  ).resolves.toEqual(project);
  await expect(fetchCachedProject(connection, 80, signal)).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
  expect(
    queryClient.getQueryState(gitlabProjectKey(connection, 80))?.fetchStatus,
  ).toBe('idle');
});

it('does not cancel a shared lookup when one caller leaves', async () => {
  const response = Promise.withResolvers<Response>();
  const fetch = vi.fn(() => response.promise);
  vi.stubGlobal('fetch', fetch);
  const first = createLifecycle();
  const closed = fetchCachedProject(connection, project.id, first.signal);
  const open = fetchCachedProject(
    connection,
    project.id,
    createLifecycle().signal,
  );
  first.abort();
  await expect(closed).rejects.toMatchObject({ name: 'AbortError' });

  response.resolve(Response.json(project));
  await expect(open).resolves.toEqual(project);
  expect(fetch).toHaveBeenCalledOnce();
});
