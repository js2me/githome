import { afterEach, expect, it, vi } from 'vitest';
import {
  listAccessRequests,
  projectAccess,
  type RequestDecision,
  requestRoles,
  requestTarget,
  reviewAccessRequest,
} from './access-requests';
import type { AccessRequest } from './contracts';

const connection = {
  id: 'test',
  provider: 'gitlab',
  gitlabUrl: 'https://git.example',
  gitToken: 'fixture',
} as const;
const project = {
  id: 77,
  name: 'Repo',
  path_with_namespace: 'team/repo',
  web_url: 'https://git.example/team/repo',
  permissions: {
    group_access: { access_level: 40 },
    project_access: { access_level: 20 },
  },
};
const group = { id: 8, name: 'Team', full_path: 'team', parent_id: null };
const request: AccessRequest = {
  id: 15,
  name: 'Applicant',
  username: 'applicant',
  requested_at: '2026-12-20T16:40:14Z',
  state: 'active',
};
const projectTarget = requestTarget(project, projectAccess(project))!;
const groupTarget = requestTarget(group, 50)!;
const approve = { type: 'approve', role: 20 } as const;
const deny = { type: 'deny' } as const;
const signal = new AbortController().signal;
afterEach(() => vi.unstubAllGlobals());

it('limits the review queue and grants to the authenticated user’s effective role and resource type', () => {
  expect(projectAccess(project)).toBe(40);
  expect(requestTarget(project, 30)).toBeUndefined();
  expect(requestTarget(group, 40)).toBeUndefined();
  expect(requestTarget({ ...project, archived: true }, 50)).toBeUndefined();
  expect(
    requestTarget({ ...group, marked_for_deletion_at: '2027-01-01' }, 50),
  ).toBeUndefined();
  expect(requestRoles(projectTarget)).toEqual([10, 15, 20, 25, 30, 40]);
  expect(requestRoles(requestTarget(project, 50)!)).toEqual([
    10, 15, 20, 25, 30, 40, 50,
  ]);
  expect(requestRoles(groupTarget)).toEqual([5, 10, 15, 20, 25, 30, 40, 50]);
  for (const extra of [
    { parent_id: 1 },
    { full_path: 'parent/team' },
    { plan: 'free' },
  ]) {
    expect(
      requestRoles(requestTarget({ ...group, ...extra }, 50)!),
    ).not.toContain(5);
  }
});

it('follows access request pagination without using a cached response', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json([request], { headers: { 'X-Next-Page': '2' } }),
    )
    .mockResolvedValueOnce(Response.json([{ ...request, id: 20 }]));
  vi.stubGlobal('fetch', fetch);
  const rows = await listAccessRequests(
    connection,
    projectTarget.scope,
    signal,
  );
  expect(rows.map((item) => item.id)).toEqual([15, 20]);
  expect(fetch.mock.calls[1][0]).toMatch(
    /\/projects\/77\/access_requests\?per_page=100&page=2$/,
  );
  expect(
    fetch.mock.calls.every(([, options]) => options.cache === 'no-store'),
  ).toBe(true);
});

it.each([
  { id: -1 },
  { id: '15' },
  { username: null },
  { requested_at: 'invalid' },
])('rejects malformed pending requests before review', async (fields) => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(Response.json([{ ...request, ...fields }])),
  );
  await expect(
    listAccessRequests(connection, groupTarget.scope, signal),
  ).rejects.toMatchObject({ key: 'gitlab.gitlabReturnedAnInvalidList' });
});

it.each([
  [
    projectTarget,
    approve,
    'PUT',
    '/projects/77/access_requests/15/approve?access_level=20',
  ],
  [projectTarget, deny, 'DELETE', '/projects/77/access_requests/15'],
  [
    groupTarget,
    { type: 'approve', role: 5 },
    'PUT',
    '/groups/8/access_requests/15/approve?access_level=5',
  ],
  [groupTarget, deny, 'DELETE', '/groups/8/access_requests/15'],
] as const)(
  'checks current permissions before acting on a pending request',
  async (target, decision, method, path) => {
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({ id: 1 }));
    if ('groupId' in target.scope) {
      fetch
        .mockResolvedValueOnce(Response.json(group))
        .mockResolvedValueOnce(Response.json({ id: 1, access_level: 50 }));
    } else fetch.mockResolvedValueOnce(Response.json(project));
    fetch
      .mockResolvedValueOnce(Response.json([request]))
      .mockResolvedValueOnce(
        decision.type === 'approve'
          ? Response.json({ id: 15, access_level: decision.role })
          : new Response(null, { status: 204 }),
      );
    vi.stubGlobal('fetch', fetch);
    await reviewAccessRequest(connection, target, request, decision, signal);
    const [url, options] = fetch.mock.calls.at(-1)!;
    expect(url.endsWith(`/api/v4${path}`)).toBe(true);
    expect(options.method).toEqual(method);
    expect(
      fetch.mock.calls
        .slice(0, -1)
        .every(([, init]) => init.cache === 'no-store' && !init.method),
    ).toBe(true);
    if ('groupId' in target.scope)
      expect(fetch.mock.calls[2][0]).toMatch(/\/groups\/8\/members\/all\/1$/);
  },
);

it.each([
  { actor: request.id },
  { project: { ...project, id: 78 } },
  { project: { ...project, path_with_namespace: 'other/repo' } },
  { project: { ...project, permissions: {} } },
  { project: { ...project, archived: true } },
  { items: [] },
  { items: [{ ...request, username: 'another' }] },
  { items: [{ ...request, requested_at: '2026-12-24T17:30:00Z' }] },
  { items: [{ ...request, locked: true }] },
  { items: [{ ...request, state: 'blocked' }] },
])(
  'never writes if the actor, target, or pending request is no longer valid',
  async (change) => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ id: change.actor ?? 1 }))
      .mockResolvedValueOnce(Response.json(change.project ?? project))
      .mockResolvedValueOnce(Response.json(change.items ?? [request]));
    vi.stubGlobal('fetch', fetch);
    await expect(
      reviewAccessRequest(connection, projectTarget, request, approve, signal),
    ).rejects.toMatchObject({ key: 'team.requestChanged' });
    expect(fetch.mock.calls.every(([, init]) => !init.method)).toBe(true);
  },
);

it('blocks an attempted approval after a group owner loses the role', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ id: 1 }))
    .mockResolvedValueOnce(Response.json(group))
    .mockResolvedValueOnce(Response.json({ id: 1, access_level: 40 }));
  vi.stubGlobal('fetch', fetch);
  await expect(
    reviewAccessRequest(connection, groupTarget, request, approve, signal),
  ).rejects.toMatchObject({ key: 'team.requestChanged' });
  expect(fetch.mock.calls.every(([, init]) => !init.method)).toBe(true);
});

it('never relies on GitLab’s default grant and forbids escalation', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  for (const role of [0, 5, 11, 50, NaN]) {
    const decision: RequestDecision = { type: 'approve', role };
    await expect(
      reviewAccessRequest(connection, projectTarget, request, decision, signal),
    ).rejects.toMatchObject({ key: 'team.requestChanged' });
  }
  expect(fetch).not.toHaveBeenCalled();
});
