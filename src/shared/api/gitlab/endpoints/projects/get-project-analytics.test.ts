import { expect, it, vi } from 'vitest';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { gitlabFetch } from '../../client';
import { getProjectAnalytics } from './get-project-analytics';

vi.mock('../../client', async (original) => ({
  ...(await original<typeof import('../../client')>()),
  gitlabFetch: vi.fn(),
}));

it('uses merge dates for the period and keeps partial file stats usable', async () => {
  const connection: GitLabConnection = {
    id: 'analytics',
    provider: 'gitlab',
    gitlabUrl: 'https://gitlab.example',
    gitToken: 'mock-token',
  };
  const since = '2026-11-01T00:00:00Z';
  const until = '2026-11-30T23:59:59Z';
  const calls: string[] = [];
  vi.mocked(gitlabFetch).mockImplementation(async (_connection, path) => {
    const { pathname, searchParams } = new URL(path, connection.gitlabUrl);
    calls.push(pathname);
    switch (pathname) {
      case '/projects/7/repository/commits':
        expect(searchParams.get('ref_name')).toBe('main');
        return Response.json([]);
      case '/projects/7/merge_requests':
        expect(searchParams.get('updated_after')).toBe(since);
        return Response.json([
          { iid: 1, merged_at: since },
          { iid: 2, merged_at: '2026-10-01T00:00:00Z', updated_at: since },
          { iid: 3, merged_at: until },
          { iid: 4, merged_at: until, changes_count: '1000+' },
        ]);
      case '/projects/7/merge_requests/1':
        return Response.json({});
      case '/projects/7/merge_requests/1/diffs':
        return searchParams.get('page') === '1'
          ? Response.json([{}, {}], { headers: { 'X-Next-Page': '2' } })
          : Response.json([{}]);
      case '/projects/7/merge_requests/3':
        throw new Error('File stats not available');
      default:
        throw new Error(`Unexpected request: ${path}`);
    }
  });

  const progress = vi.fn();
  const analytics = await getProjectAnalytics(
    connection,
    7,
    'main',
    since,
    until,
    new AbortController().signal,
    progress,
  );
  expect(
    analytics.mergedMergeRequests.map(({ iid, changes_count }) => [
      iid,
      changes_count,
    ]),
  ).toEqual([
    [1, '3'],
    [3, undefined],
    [4, '1000+'],
  ]);
  expect(calls).not.toContain('/projects/7/merge_requests/2');
  expect(calls).not.toContain('/projects/7/merge_requests/4');
  expect(progress).toHaveBeenLastCalledWith(analytics);
});
