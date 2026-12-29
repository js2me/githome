import { afterEach, expect, it, vi } from 'vitest';
import { parseLocalRemote } from '@/shared/lib/local-copies/remote';
import type { LocalCheckout } from '@/shared/lib/local-copies/types';
import { matchCopies, projectCandidate } from './discovery';

const connection = {
  id: 'a',
  gitlabUrl: 'https://git.example.org/lab',
  provider: 'gitlab',
  gitToken: 'fixture',
} as const;
function checkout(url: string): LocalCheckout {
  return {
    entry: { id: 'abc', path: '/work/demo', projectId: 0, connectionId: 'a' },
    head: 'a',
    branch: 'main',
    tracking: null,
    remotes: [parseLocalRemote('origin', url)!],
  };
}
afterEach(() => vi.unstubAllGlobals());

it('uses only the active GitLab origin and relative installation path', () => {
  const url = connection.gitlabUrl;
  expect(projectCandidate(checkout(`${url}/team/demo.git`), url)?.path).toBe(
    'team/demo',
  );
  expect(
    projectCandidate(checkout('https://git.example.org/team/demo.git'), url),
  ).toBeUndefined();
  expect(
    projectCandidate(checkout('https://example.org/lab/team/demo.git'), url),
  ).toBeUndefined();
});
it('rejects unmatched SSH hosts before any request and verifies the advertised port', async () => {
  const fetch = vi.fn(async () =>
    Response.json({
      id: 2,
      path_with_namespace: 'team/demo',
      ssh_url_to_repo: 'git@git.example.org:team/demo.git',
    }),
  );
  vi.stubGlobal('fetch', fetch);
  const rows = await matchCopies(
    [
      checkout('git@other.org:team/demo.git'),
      checkout('ssh://git@git.example.org:2200/team/demo.git'),
      checkout('git@git.example.org:team/demo.git'),
    ],
    connection,
    new AbortController().signal,
  );
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(rows.map((r) => r.project?.id)).toEqual([undefined, undefined, 2]);
});
