import { afterEach, describe, expect, it, vi } from 'vitest';
import { getPipelineUsers } from './get-pipeline-users';

const connection = {
  id: 'test',
  gitlabUrl: 'https://gitlab.test',
  gitToken: 'fixture',
};

describe('getPipelineUsers', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('maps pipeline users by ID across bounded batches and omits missing users', async () => {
    const user = {
      name: 'Test User',
      username: 'tester',
      avatar_url: '/avatar',
    };
    const other = { username: 'another' };
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        Response.json({
          data: { project: { run0: { user }, run1: { user: null } } },
        }),
      )
      .mockResolvedValueOnce(
        Response.json({ data: { project: { run0: { user: other } } } }),
      );
    vi.stubGlobal('fetch', fetch);
    const ids = Array.from({ length: 21 }, (_, index) => index + 100);
    const signal = new AbortController().signal;

    await expect(
      getPipelineUsers(connection, 'group/project', ids, signal),
    ).resolves.toEqual({ 100: user, 120: other });

    expect(fetch).toHaveBeenCalledTimes(2);
    const requests = fetch.mock.calls.map(([, init]) => {
      expect(init?.signal).toBe(signal);
      return JSON.parse(String(init?.body));
    });
    expect(requests[0].query).toContain('avatar_url: avatarUrl');
    expect(requests[0].variables.run19).toBe('gid://gitlab/Ci::Pipeline/119');
    expect(requests[1].variables).toEqual({
      path: 'group/project',
      run0: 'gid://gitlab/Ci::Pipeline/120',
    });
  });
});
