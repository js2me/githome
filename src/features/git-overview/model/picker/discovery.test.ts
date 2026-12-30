import { queryClient } from 'mobx-tanstack-query/preset';
import { afterEach, expect, it, vi } from 'vitest';
import { gitlabRestResourceKey } from '@/shared/api/gitlab/queries/core/keys';
import { gitlabProjectKey } from '@/shared/api/gitlab/queries/projects/cache';
import { parseLocalRemote } from '@/shared/lib/local-copies/remote';
import type { LocalCheckout } from '@/shared/lib/local-copies/types';
import {
  folderLabel,
  localCandidates,
  matchCopies,
  projectCandidate,
} from './discovery';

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
afterEach(() => {
  queryClient.clear();
  vi.unstubAllGlobals();
});

it.each([
  ['/work/sub/repo', '/work', 'sub/repo'],
  ['/work/repo', '/work/repo', '/work/repo'],
  ['/worktree/repo', '/work', '/worktree/repo'],
  ['/work/repo', '/', 'work/repo'],
  ['C:\\work\\demo', 'C:\\work', 'demo'],
  ['C:\\work\\demo', 'C:\\', 'work\\demo'],
  ['\\\\server\\share\\team\\repo', '\\\\server\\share', 'team\\repo'],
])('shortens %s only within the selected root %s', (path, root, expected) => {
  expect(folderLabel(path, root)).toBe(expected);
  expect(folderLabel(path)).toBe(path);
});

it('previews paths without network access, including existing and unrelated copies', () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const other = checkout('git@git.example.org:team/other.git');
  other.entry.connectionId = 'foreign';
  const rows = localCandidates(
    [
      checkout('git@other.org:private/hidden.git'),
      checkout('git@git.example.org:team/demo.git'),
      other,
    ],
    connection,
    new Set(['/work/demo']),
  );
  expect(rows).toMatchObject([
    { candidate: undefined, registered: true },
    { candidate: 'team/demo', registered: true },
  ]);
  expect(fetch).not.toHaveBeenCalled();
});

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
      checkout('git@other.org:unknown/private.git'),
      checkout('ssh://git@git.example.org:2200/team/demo.git'),
      checkout('git@git.example.org:team/demo.git'),
    ],
    connection,
    new AbortController().signal,
  );
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(rows.map((r) => r.project?.id)).toEqual([undefined, undefined, 2]);
});

it.each(['project', 'list'])(
  'discovers SSH endpoints advertised in the same account (%s), then checks the exact live URL',
  async (cache) => {
    const url = 'ssh://git@ssh.example.org:2200/team/demo.git';
    const project = {
      id: 2,
      path_with_namespace: 'team/demo',
      ssh_url_to_repo: url,
    };
    const fetch = vi.fn(async () => Response.json(project));
    vi.stubGlobal('fetch', fetch);
    const lookup = () =>
      matchCopies([checkout(url)], connection, new AbortController().signal);
    const cacheProject = (id: string) => {
      const account = { ...connection, id };
      if (cache === 'project')
        queryClient.setQueryData(gitlabProjectKey(account, 2), project);
      else
        queryClient.setQueryData(
          [...gitlabRestResourceKey(account, '/projects'), 'infinite'],
          {
            pages: [{ items: [project] }],
          },
        );
    };
    cacheProject('personal');
    expect((await lookup())[0].project).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
    cacheProject(connection.id);
    expect((await lookup())[0].project?.id).toBe(project.id);
    expect(fetch).toHaveBeenCalledTimes(1);
    fetch.mockResolvedValueOnce(
      Response.json({
        ...project,
        ssh_url_to_repo: url.replace('2200', '2222'),
      }),
    );
    expect((await lookup())[0].project).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(2);
  },
);
