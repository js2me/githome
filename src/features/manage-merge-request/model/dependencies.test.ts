import { afterEach, expect, it, vi } from 'vitest';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import {
  listDependencies,
  removeDependency,
} from '@/shared/api/gitlab/endpoints/merge-requests/management/dependencies';
import { dependencyError, linkRequest } from './dependencies';

const connection = {
  id: 'test',
  gitlabUrl: 'https://gitlab.example.com',
  gitToken: 'test',
};
const request = {
  id: 111,
  iid: 1,
  state: 'opened',
  title: 'Demo',
  source_branch: 'feat',
  target_branch: 'main',
  web_url: '',
  updated_at: '',
};
afterEach(() => vi.unstubAllGlobals());

it.each([
  [true, 12, 8, 111],
  [false, 4, 1, 999],
] as const)(
  'links cross-project MRs with blocksOther=%s',
  async (reverse, project, iid, blockingId) => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ project_id: 12, iid: 8, id: 999 }))
      .mockResolvedValueOnce(Response.json({ id: 554 }));
    vi.stubGlobal('fetch', fetch);
    await linkRequest(
      connection,
      4,
      request,
      'https://gitlab.example.com/a/b/-/merge_requests/8',
      reverse,
      new AbortController().signal,
    );
    expect(fetch.mock.calls[1][0]).toContain(
      `/projects/${project}/merge_requests/${iid}/blocks`,
    );
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({
      blocking_merge_request_id: blockingId,
    });
  },
);
it('preserves restricted dependencies, handles tier errors and removes by block ID', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json([{ id: 17 }]))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetch);
  expect(await listDependencies(connection, 1, 9)).toEqual([{ id: 17 }]);
  await removeDependency(connection, 1, 9, 17);
  expect(fetch.mock.calls[1][0]).toContain(
    '/projects/1/merge_requests/9/blocks/17',
  );
  expect(dependencyError(new GitLabApiError(403))).toContain('tier');
});

it('reads the MRs blocked by the selected MR separately from its blockers', async () => {
  const other = { ...request, id: 777, iid: 6 };
  const fetch = vi.fn().mockResolvedValueOnce(
    Response.json([
      {
        id: 11,
        blocking_merge_request: request,
        blocked_merge_request: other,
      },
    ]),
  );
  vi.stubGlobal('fetch', fetch);
  const rows = await listDependencies(
    connection,
    1,
    request.iid,
    undefined,
    true,
  );
  expect(rows[0].blocked_merge_request).toEqual(other);
  expect(fetch.mock.calls[0][0]).toContain(
    '/projects/1/merge_requests/1/blockees?',
  );
});
