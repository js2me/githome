import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type {
  GitLabMergeRequestDC,
  GitLabProjectDC,
} from '../../../data-contracts';
import {
  checkBulkLabels,
  readBulkRequest,
  writeBulkFields,
  writeBulkSubscription,
} from './edit';

const scope = {
  project: {
    id: 77,
    name: 'session',
    path_with_namespace: 'team/session',
    web_url: 'https://example.test/team/session',
  },
  connection: {
    id: 'test',
    gitlabUrl: 'https://example.test',
    gitToken: 'test',
  },
};
const mr: GitLabMergeRequestDC = {
  id: 21,
  iid: 1,
  project_id: 77,
  title: 'Session',
  source_branch: 'dev',
  target_branch: 'main',
  web_url: 'https://example.test',
  state: 'opened',
  updated_at: '2026-11-30T10:00:00Z',
  sha: 'abc',
  labels: ['backend', 'api'],
  subscribed: true,
  assignees: [{ id: 5 }],
};
const signal = new AbortController().signal;
const request = vi.fn<typeof fetch>();
const read = (
  project: Partial<GitLabProjectDC> = {},
  change: Partial<GitLabMergeRequestDC> = {},
  canUpdate: boolean | undefined = true,
  canManage = true,
) => {
  request
    .mockResolvedValueOnce(
      Response.json({
        ...scope.project,
        permissions: { group_access: { access_level: 30 } },
        ...project,
      }),
    )
    .mockResolvedValueOnce(Response.json({ ...mr, ...change }))
    .mockResolvedValueOnce(
      Response.json({
        data: {
          project: {
            userPermissions: {},
            mergeRequest: {
              userPermissions: {
                adminMergeRequest: canManage,
                updateMergeRequest: canUpdate,
              },
            },
          },
        },
      }),
    );
  return readBulkRequest(scope, mr, signal, true);
};
beforeEach(() => {
  request.mockReset();
  vi.stubGlobal('fetch', request);
});
afterEach(() => vi.unstubAllGlobals());

it('rechecks the project, MR and permissions with fresh reads, ignoring only order', async () => {
  await expect(read({}, { labels: ['api', 'backend'] })).resolves.toMatchObject(
    { id: 21 },
  );
  expect(request).toHaveBeenCalledTimes(3);
  expect(request.mock.calls.slice(0, 2).map((call) => call[1]?.cache)).toEqual([
    'no-store',
    'no-store',
  ]);
  expect(JSON.parse(String(request.mock.calls[2][1]?.body)).variables).toEqual({
    path: 'team/session',
    iid: '1',
  });
});

it.each([
  { id: 99 },
  { iid: 22 },
  { project_id: 76 },
  { updated_at: 'later' },
  { sha: 'another' },
  { state: 'merged' },
  { subscribed: false },
  { assignees: [] },
  { labels: [] },
])('rejects stale requests %o', async (change) => {
  await expect(read({}, change)).rejects.toMatchObject({ reason: 'stale' });
});

it.each([
  { archived: true },
  { marked_for_deletion_at: 'later' },
  { merge_requests_access_level: 'disabled' },
  { permissions: { project_access: { access_level: 20 } } },
])('blocks read-only projects %o', async (project) => {
  await expect(read(project)).rejects.toMatchObject({ reason: 'denied' });
});

it('fails closed on missing or insufficient permissions and a moved project', async () => {
  await expect(read({}, {}, false)).rejects.toMatchObject({ reason: 'denied' });
  await expect(read({}, {}, true, false)).rejects.toMatchObject({
    reason: 'denied',
  });
  await expect(
    read({ path_with_namespace: 'team/moved' }),
  ).rejects.toMatchObject({ reason: 'stale' });
  request
    .mockResolvedValueOnce(Response.json(scope.project))
    .mockResolvedValueOnce(Response.json(mr))
    .mockResolvedValueOnce(Response.json({ data: { project: null } }));
  await expect(readBulkRequest(scope, mr, signal, true)).rejects.toMatchObject({
    reason: 'denied',
  });
});

it('validates label IDs and unchanged titles without creating any labels', async () => {
  const labels = [{ id: '88', name: 'backend' }];
  for (const response of [
    Response.json({ id: 88, name: 'backend', archived: true }),
    Response.json({ id: 88, name: 'renamed' }),
    Response.json({ id: 89, name: 'backend' }),
    new Response(null, { status: 404 }),
  ]) {
    request.mockResolvedValueOnce(response);
    await expect(checkBulkLabels(scope, labels, signal)).rejects.toMatchObject({
      reason: 'labelChanged',
    });
  }
  request.mockResolvedValueOnce(Response.json({ id: 88, name: 'backend' }));
  await checkBulkLabels(scope, labels, signal);
  for (const [url, options] of request.mock.calls) {
    expect(String(url)).toContain(
      '/projects/77/labels/88?include_ancestor_groups=true',
    );
    expect(options?.cache).toBe('no-store');
    expect(options?.method ?? 'GET').toBe('GET');
  }
});

it('uses only requested PUT parameters and separate subscription endpoints', async () => {
  request.mockImplementation(async () => Response.json(mr));
  const fields = {
    reviewer_ids: [],
    milestone_id: 0,
    state_event: 'reopen' as const,
  };
  await writeBulkFields(scope, mr.iid, fields, signal);
  await writeBulkSubscription(scope, mr.iid, true, signal);
  await writeBulkSubscription(scope, mr.iid, false, signal);
  const root = '/projects/77/merge_requests/1';
  expect(
    request.mock.calls.map(([url, options]) => [
      options?.method,
      String(url).split('/api/v4').at(-1),
      JSON.parse(String(options?.body)),
    ]),
  ).toEqual([
    ['PUT', root, fields],
    ['POST', `${root}/subscribe`, {}],
    ['POST', `${root}/unsubscribe`, {}],
  ]);
});
