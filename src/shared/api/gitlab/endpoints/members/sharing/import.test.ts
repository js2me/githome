import { afterEach, expect, it, vi } from 'vitest';
import { getInvitations } from '../members';
import { other, permissions, project, setup } from './fixture';
import { findProjects, importTeam, previewImport } from './import';
import { candidate } from './target';

afterEach(() => vi.unstubAllGlobals());
const admin = { id: 1, username: 'admin', access_level: 40 };
const owner = {
  id: 2,
  username: 'alice',
  access_level: 50,
  expires_at: '2037-03-09',
};
const invitation = {
  created_at: '2026-11-01T00:00:00Z',
  invite_email: 'invite@example.test',
  invite_token: 'sensitive',
  access_level: 10,
  expires_at: '2036-08-07T12:01:00Z',
};
const source = candidate({ ...other, web_url: '' });
const target = candidate({ ...project, web_url: '' });
function mockTeam() {
  const env = setup();
  const { reads, connection, signal } = env;
  reads['/projects/17'] = { ...project, ...permissions(40) };
  reads['/projects/17/members'] = [admin];
  reads['/projects/70/members'] = [admin, owner];
  reads['/projects/70/invitations'] = [invitation];
  const preview = () => previewImport(connection, source, target, signal);
  return { ...env, preview };
}
it('filters out the active project and searches for manageable sources', async () => {
  const { reads, connection, signal, fetch } = mockTeam();
  reads['/projects'] = [project, other, { ...other, id: 59, archived: true }];
  expect(await findProjects(connection, 17, 'tools', signal)).toEqual([source]);
  expect(fetch.mock.calls[0][0]).toContain('min_access_level=40');
});

it('accepts invitations without numeric IDs and never sends invite tokens into the UI', async () => {
  const { connection, signal } = mockTeam();
  const result = await getInvitations(connection, { projectId: 70 }, signal);
  expect(result).toMatchObject([{ invite_email: invitation.invite_email }]);
  expect(result[0]).not.toHaveProperty('invite_token');
});

it('previews direct users and invitations with a role cap and skips existing members', async () => {
  const { preview, connection, signal, fetch, write } = mockTeam();
  const list = await preview();
  expect(list.members).toMatchObject([
    { name: 'invite@example.test', level: 10, expires: '2036-08-07' },
    { name: '@alice', level: 40, expires: '2037-03-09' },
  ]);
  write.mockReturnValueOnce(Response.json({ status: 'success' }));
  await expect(importTeam(connection, list, signal)).resolves.toEqual({
    failures: [],
  });
  expect(write).toHaveBeenCalledOnce();
  expect(fetch.mock.calls.at(-1)?.[0]).toMatch(
    /\/projects\/17\/import_project_members\/70$/,
  );
  for (const [, options] of fetch.mock.calls)
    expect(options.cache).toBe('no-store');
});

it.each([
  ['/projects/17', { ...project, ...permissions(30) }],
  ['/projects/70', { ...other, ...permissions(20) }],
  ['/projects/70', { ...other, path_with_namespace: 'another/project' }],
  ['/projects/70', { ...other, archived: true }],
  ['/projects/70/members', [{ ...owner, access_level: 40 }]],
  ['/projects/70/members', [{ ...owner, member_role_id: 44 }]],
  ['/projects/70/members', [{ ...owner, username: 'changed' }]],
  ['/projects/17/members', [admin, owner]],
  ['/projects/70/invitations', []],
  [
    '/projects/70/invitations',
    [{ ...invitation, created_at: '2026-12-01T00:00:00Z' }],
  ],
  ['/user', { id: 8 }],
] as const)(
  'blocks import when the reviewed team, source, actor or destination changed (case %#)',
  async (path, response) => {
    const { connection, signal, reads, preview, write } = mockTeam();
    const list = await preview();
    reads[path] = response;
    await expect(importTeam(connection, list, signal)).rejects.toThrow();
    expect(write).not.toHaveBeenCalled();
  },
);

it('returns a partial failure even on HTTP 200', async () => {
  const { connection, signal, preview, write } = mockTeam();
  write.mockReturnValueOnce(
    Response.json({
      status: 'error',
      message: { alice: 'Seat limit' },
      total_members_count: 2,
    }),
  );
  await expect(
    importTeam(connection, await preview(), signal),
  ).resolves.toEqual({
    total: 2,
    failures: [{ name: 'alice', reason: 'Seat limit' }],
  });
  expect(write).toHaveBeenCalledOnce();
});
it.each([
  {},
  { status: 'error' },
  { status: 'error', message: {}, total_members_count: 1 },
  {
    status: 'error',
    message: { alice: 'Denied', bob: 'Denied' },
    total_members_count: 1,
  },
])('never retries an invalid success response (case %#)', async (payload) => {
  const { connection, signal, preview, write } = mockTeam();
  write.mockReturnValueOnce(Response.json(payload));
  await expect(
    importTeam(connection, await preview(), signal),
  ).rejects.toMatchObject({ key: 'teamLinks.uncertain' });
  expect(write).toHaveBeenCalledOnce();
});
