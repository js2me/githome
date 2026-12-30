import { afterEach, expect, it, vi } from 'vitest';
import {
  fetchGitlabWebResponse,
  gitlabFetch,
  gitlabGraphql,
  gitlabWebFetch,
} from './client';

const account = {
  id: 'personal',
  gitlabUrl: 'https://gitlab.example/team-subpath',
  gitToken: 'fake+test/secret',
};

afterEach(() => vi.unstubAllGlobals());

it('keeps GitLab web, REST and GraphQL credentials in the header and preserves the supplied query', async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockImplementation(async () => Response.json({ data: {} }));
  vi.stubGlobal('fetch', fetch);
  const web = '/org/project/-';
  await gitlabWebFetch(
    account,
    `${web}/merge_requests/42/diffs_metadata.json?diff_id=12`,
  );
  await fetchGitlabWebResponse(account, `${web}/environments.json`, {
    query: { scope: 'active', search: 'dynamic preview', page: 2 },
  });
  await fetchGitlabWebResponse(account, `${web}/environments/3/stop`, {
    method: 'POST',
  });
  await gitlabFetch(account, '/projects/77/merge_requests/42/raw_diffs');
  await gitlabGraphql(account, 'query TestCurrentUser {currentUser {id}}');
  const urls = fetch.mock.calls.map(([input, init]) => {
    expect(new Headers(init?.headers).get('PRIVATE-TOKEN')).toBe(
      account.gitToken,
    );
    const url = new URL(String(input), account.gitlabUrl);
    expect(url.pathname).toContain('/team-subpath/');
    expect(url.searchParams.has('private_token')).toBe(false);
    return Object.fromEntries(url.searchParams);
  });
  expect(urls).toEqual([
    { diff_id: '12' },
    { scope: 'active', search: 'dynamic preview', page: '2' },
    {},
    {},
    {},
  ]);
});
