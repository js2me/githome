import { beforeEach, expect, it, vi } from 'vitest';
import type {
  GitLabMergeRequestDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab/data-contracts';
import { fetchCachedProject } from '@/shared/api/gitlab/queries/projects/cache';
import { parseLocalRemote } from '@/shared/lib/local-copies/remote';
import type {
  LocalCheckout,
  LocalRemote,
} from '@/shared/lib/local-copies/types';
import { rankRequests, sourceProjects } from './match';

vi.mock('@/shared/api/gitlab/queries/projects/cache', () => ({
  fetchCachedProject: vi.fn(),
}));
const target: GitLabProjectDC = {
  id: 37,
  name: 'Demo',
  path_with_namespace: 'company/team/demo',
  web_url: 'https://gitlab.example/git/company/team/demo',
  ssh_url_to_repo: 'ssh://git@ssh.example:2222/company/team/demo.git',
};
const fork: GitLabProjectDC = {
  ...target,
  id: 41,
  path_with_namespace: 'user/demo',
  ssh_url_to_repo: 'ssh://git@ssh.example:2222/user/demo.git',
  forked_from_project: { id: target.id },
};
const connection = {
  id: 'test',
  gitlabUrl: 'https://gitlab.example/git',
  gitToken: 'fixture',
};

const remote = (name: string, url: string) =>
  parseLocalRemote(name, url) as LocalRemote;

const checkout: LocalCheckout = {
  entry: { connectionId: 'test', projectId: 37, path: '/checkout', id: 'copy' },
  branch: 'local-name',
  head: 'first',
  tracking: { remote: 'fork', branch: 'feature' },
  remotes: [
    remote('origin', `${target.web_url}.git`),
    remote('fork', fork.ssh_url_to_repo ?? ''),
  ],
};

const request = (
  iid: number,
  fields: Partial<GitLabMergeRequestDC> = {},
): GitLabMergeRequestDC => ({
  id: iid,
  iid,
  title: 'Fixture',
  web_url: `${target.web_url}/-/merge_requests/${iid}`,
  state: 'opened',
  source_branch: 'feature',
  target_branch: 'main',
  source_project_id: fork.id,
  updated_at: '',
  sha: 'first',
  ...fields,
});

beforeEach(() => vi.resetAllMocks());

it('matches the tracking fork over origin, including custom SSH host and port', async () => {
  vi.mocked(fetchCachedProject).mockResolvedValue(fork);
  await expect(
    sourceProjects(checkout, connection, target, new AbortController().signal),
  ).resolves.toEqual([{ id: fork.id, remote: 'fork' }]);
  expect(fetchCachedProject).toHaveBeenCalledWith(
    connection,
    'user/demo',
    expect.any(AbortSignal),
  );
});

it('matches a GitLab configured under a prefix and supports scp-style clone URLs', async () => {
  expect(
    remote('origin', 'git@gitlab.example:company/team/demo.git'),
  ).toMatchObject({
    transport: 'ssh',
    host: 'gitlab.example',
    port: '22',
    path: 'company/team/demo',
  });
  await expect(
    sourceProjects(
      { ...checkout, remotes: checkout.remotes.slice(0, 1) },
      connection,
      target,
      new AbortController().signal,
    ),
  ).resolves.toEqual([{ id: target.id, remote: 'origin' }]);
});

it('rejects an unrelated repo and an SSH remote on the wrong port', async () => {
  vi.mocked(fetchCachedProject).mockResolvedValue({
    ...fork,
    forked_from_project: null,
  });
  await expect(
    sourceProjects(
      { ...checkout, remotes: checkout.remotes.slice(1) },
      connection,
      target,
      new AbortController().signal,
    ),
  ).resolves.toEqual([]);
  await expect(
    sourceProjects(
      {
        ...checkout,
        remotes: [remote('fork', 'ssh://git@ssh.example:2223/user/demo.git')],
      },
      connection,
      target,
      new AbortController().signal,
    ),
  ).resolves.toEqual([]);
});

it('ranks current heads, keeps ties, and requires exact HEAD when detached', () => {
  const requests = [
    request(1, { sha: 'old' }),
    request(2),
    request(3),
    request(4, { source_project_id: target.id }),
    request(5, { state: 'closed' }),
    request(6, { source_branch: 'other' }),
  ];
  const sources = new Set([fork.id]);
  expect(
    rankRequests(requests, sources, 'feature', 'first').map((mr) => mr.iid),
  ).toEqual([2, 3]);
  expect(
    rankRequests(requests, sources, 'feature', 'local-commit').map(
      (mr) => mr.iid,
    ),
  ).toEqual([1, 2, 3]);
  expect(
    rankRequests(requests, sources, null, 'first').map((mr) => mr.iid),
  ).toEqual([2, 3, 6]);
  expect(rankRequests(requests, sources, null, 'local-commit')).toEqual([]);
});
