import { environmentManager, isServer } from '@tanstack/query-core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { afterEach, expect, it, vi } from 'vitest';
import { createAnalyticsQuery } from '../../queries/analytics';
import {
  type GitLabUserAnalyticsDC,
  getUserAnalytics,
} from './get-user-analytics';

const connection = {
  id: 'test',
  gitlabUrl: 'https://gitlab.example',
  gitToken: 'mock-token',
};
const user = {
  id: 7,
  username: 'alice',
  name: 'Alice',
  email: 'alice@example.org',
};
const since = '2026-09-30T00:00:00Z';
const until = '2026-12-28T23:59:59Z';
const request = { id: 1, project_id: 43, merged_at: since, changes_count: '1' };
const project = {
  id: 42,
  path_with_namespace: 'team/app',
  default_branch: 'main',
};
const next = { headers: { 'X-Next-Page': '2' } };

function mockGitlab(
  handle: (
    path: string,
    query: URLSearchParams,
    signal: AbortSignal,
  ) => Response | Promise<Response>,
) {
  vi.stubGlobal('fetch', async (input: string, init: RequestInit) => {
    const url = new URL(input, 'https://app.example');
    return handle(
      url.pathname.split('/api/v4')[1],
      url.searchParams,
      init.signal!,
    );
  });
}

afterEach(() => {
  queryClient.clear();
  environmentManager.setIsServer(() => isServer);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('shows the first MR page before discovery finishes and checks active projects and MR targets once', async () => {
  const page = Promise.withResolvers<Response>();
  const membership = Promise.withResolvers<Response>();
  const progress: GitLabUserAnalyticsDC[] = [];
  const scanned: string[] = [];
  mockGitlab((path, query) => {
    switch (path) {
      case '/user':
        return Response.json(user);
      case '/user/emails':
        return Response.json([
          { id: 1, email: 'alias@example.org', confirmed_at: since },
          { id: 2, email: 'unconfirmed@example.org' },
        ]);
      case '/merge_requests':
        return query.get('page') === '1'
          ? Response.json(
              [request, { ...request, id: 2, merged_at: '2026-09-01' }],
              next,
            )
          : page.promise;
      case '/users/7/contributed_projects':
        return Response.json([
          project,
          { ...project, id: 44, last_activity_at: '2025-09-01' },
        ]);
      case '/projects':
        expect(query.get('last_activity_after')).toBe(since);
        expect(query.get('membership')).toBe('true');
        expect(query.get('simple')).toBe('true');
        return membership.promise;
      case '/projects/42/repository/commits':
        scanned.push(path);
        expect(query.get('ref_name')).toBe('main');
        return Response.json([
          { id: 'a', author_email: 'Alice@example.org' },
          { id: 'b', author_email: 'alias@example.org' },
          { id: 'c', author_email: 'unconfirmed@example.org' },
        ]);
      case '/projects/43/repository/commits':
        scanned.push(path);
        expect(query.has('ref_name')).toBe(false);
        return Response.json([{ id: 'a', author_email: user.email }]);
      default:
        throw new Error(path);
    }
  });
  const result = getUserAnalytics(
    connection,
    { id: user.id },
    since,
    until,
    new AbortController().signal,
    (data) => progress.push(data),
  );
  await vi.waitFor(() =>
    expect(progress.at(-1)?.mergedMergeRequests).toEqual([request]),
  );
  const first = progress.at(-1);
  expect(first?.user.username).toBe('alice');
  page.resolve(Response.json([{ ...request, id: 3, merged_at: until }]));
  await vi.waitFor(() =>
    expect(progress.at(-1)?.mergedMergeRequests).toHaveLength(2),
  );
  membership.resolve(
    Response.json([project, { ...project, id: 45, default_branch: null }]),
  );
  const final = await result;
  expect(first?.projectPaths[45]).toBeUndefined();
  expect(final.projectPaths[45]).toBe('team/app');
  expect(final.commits.map((item) => item.id).sort()).toEqual(['a', 'b']);
  expect(scanned.sort()).toEqual([
    '/projects/42/repository/commits',
    '/projects/43/repository/commits',
  ]);
  expect(final.partialProjects).toBe(false);
});

it('continues scanning while one repository is slow and preserves the other results', async () => {
  const slow = Promise.withResolvers<Response>();
  const projects = Array.from({ length: 8 }, (_, i) => ({
    ...project,
    id: i + 1,
  }));
  mockGitlab((path, query) => {
    if (path === '/user') return Response.json(user);
    if (path === '/projects') return Response.json(projects);
    if (path === '/projects/1/repository/commits')
      return query.get('page') === '1'
        ? Response.json([{ id: 'first', author_email: user.email }], next)
        : slow.promise;
    if (path === '/projects/8/repository/commits')
      return Response.json([{ id: 'last', author_email: user.email }]);
    return Response.json([]);
  });
  let progress: GitLabUserAnalyticsDC | undefined;
  const result = getUserAnalytics(
    connection,
    { id: user.id },
    since,
    until,
    new AbortController().signal,
    (data) => {
      progress = data;
    },
  );
  await vi.waitFor(() =>
    expect(progress?.projectScan).toEqual({ checked: 7, total: 8 }),
  );
  expect(progress?.commits.map((commit) => commit.id).sort()).toEqual([
    'first',
    'last',
  ]);
  slow.resolve(new Response(null, { status: 403 }));
  expect(await result).toMatchObject({
    partialProjects: true,
    commits: [{ id: 'first' }, { id: 'last' }],
  });
});

it('times out only after inactivity, aborts pending requests and allows manual retry', async () => {
  environmentManager.setIsServer(() => false);
  vi.useFakeTimers();
  const requests = Promise.withResolvers<Response>();
  const ignored = Promise.withResolvers<Response>();
  const controller = new AbortController();
  const progress = vi.fn();
  let stalled: AbortSignal | undefined;
  let attempts = 0;
  mockGitlab((path, _query, signal) => {
    if (path === '/user') {
      attempts++;
      return Response.json(user);
    }
    if (path === '/merge_requests' && attempts === 1) return requests.promise;
    if (path === '/projects' && attempts === 1) {
      stalled = signal;
      return ignored.promise;
    }
    return Response.json([]);
  });
  try {
    const query = createAnalyticsQuery({
      globals: { stores: { settings: { activeConnection: connection } } },
      abortSignal: controller.signal,
      queryOptions: { retry: false },
      params: () => ({
        since,
        until,
        scope: { kind: 'user', target: { id: user.id } },
      }),
      onProgress: () => progress,
    });
    await vi.advanceTimersByTimeAsync(20_000);
    expect(progress).toHaveBeenCalledTimes(1);
    requests.resolve(Response.json([request]));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(progress).toHaveBeenLastCalledWith(
      expect.objectContaining({ mergedMergeRequests: [request] }),
    );
    expect(stalled?.aborted).toBe(false);
    expect(query.isFetching).toBe(true);
    await vi.advanceTimersByTimeAsync(11_000);
    expect(stalled?.aborted).toBe(true);
    expect(query.isFetching).toBe(false);
    expect(query.error).toMatchObject({
      key: 'analytics.userAnalyticsTimeout',
    });
    expect(attempts).toBe(1);
    await query.refetch();
    expect(query.error).toBeNull();
    expect(query.data?.user?.username).toBe('alice');
    expect(attempts).toBe(2);
    ignored.resolve(Response.json([project]));
    await vi.advanceTimersByTimeAsync(31_000);
    expect(progress).toHaveBeenCalledTimes(2);
    expect(query.data?.projectPaths).toEqual({});
  } finally {
    controller.abort();
  }
});
