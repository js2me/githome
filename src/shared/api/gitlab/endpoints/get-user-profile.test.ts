import { afterEach, describe, expect, it, vi } from 'vitest';
import { getUserProfile } from './get-user-profile';

const connection = {
  id: 'test',
  gitlabUrl: 'https://gitlab.test',
  gitToken: 'test',
};
const signal = new AbortController().signal;
const user = { id: 42, username: 'alice', name: 'Alice' };

afterEach(() => vi.unstubAllGlobals());

describe('GitLab user profiles', () => {
  it('resolves an exact username before requesting the complete profile', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json([{ id: 3, username: 'someone-else' }, user]),
      )
      .mockResolvedValueOnce(Response.json({ ...user, bio: 'Biography' }));
    vi.stubGlobal('fetch', fetch);

    await expect(
      getUserProfile(connection, { username: 'Alice' }, signal),
    ).resolves.toEqual({ ...user, bio: 'Biography' });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      expect.stringMatching(/\/api\/v4\/users\?username=Alice$/),
      expect.stringMatching(/\/api\/v4\/users\/42$/),
    ]);
  });

  it('distinguishes missing users from a failed request', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 500 }));
    vi.stubGlobal('fetch', fetch);
    await expect(
      getUserProfile(connection, { id: 42 }, signal),
    ).resolves.toBeNull();
    await expect(
      getUserProfile(connection, { id: 42 }, signal),
    ).rejects.toMatchObject({ status: 500 });
  });
});
