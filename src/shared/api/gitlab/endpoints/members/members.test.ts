import { afterEach, expect, it, vi } from 'vitest';
import { inviteMember, removeMember } from './members';

const connection = {
  id: 'account',
  provider: 'gitlab',
  gitlabUrl: 'https://gitlab.example',
  gitToken: 'test',
} as const;
const signal = new AbortController().signal;
afterEach(() => vi.unstubAllGlobals());
it('keeps nested membership grants when removing a direct group membership', async () => {
  const fetch = vi
    .fn()
    .mockImplementation(() =>
      Promise.resolve(new Response(null, { status: 204 })),
    );
  vi.stubGlobal('fetch', fetch);
  await removeMember(connection, { groupId: 7 }, 12, false, signal);
  await removeMember(connection, { projectId: 7 }, 12, true, signal);
  const urls = fetch.mock.calls.map(([url]) =>
    url.slice(url.indexOf('/api/v4')),
  );
  expect(urls).toEqual([
    '/api/v4/groups/7/members/12?skip_subresources=true',
    '/api/v4/projects/7/members/12?unassign_issuables=true',
  ]);
});
it('invites a user to a group with a role and expiry date', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ status: 'success' }));
  vi.stubGlobal('fetch', fetch);
  await inviteMember(
    connection,
    { groupId: 7 },
    { user_id: 12 },
    { access_level: 20, expires_at: '2028-01-02' },
    signal,
  );
  expect(fetch.mock.calls[0][0].endsWith('/groups/7/invitations')).toBe(true);
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
    user_id: '12',
    access_level: 20,
    expires_at: '2028-01-02',
  });
});
