import { onlineManager } from '@tanstack/query-core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { afterEach, expect, it, vi } from 'vitest';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import { mergeRequestDetailKey } from '@/shared/api/gitlab/queries/merge-requests/detail-key';
import { gitlabProjectKey } from '@/shared/api/gitlab/queries/projects/cache';
import { gitlabFilesSource } from '@/shared/lib/repository-files/gitlab';
import { repositoryFilesKey } from '@/shared/lib/repository-files/queries';
import { openGitLabLink } from './open-gitlab-link';

const connection = {
  id: 'work',
  gitlabUrl: 'https://gitlab.example',
  gitToken: 'fixture',
};
const project = { id: 1, path_with_namespace: 'team/project' };
const base = `${connection.gitlabUrl}/team/project/-`;
const mr = { project_id: 1, iid: 12, title: 'Read offline' };
const signal = new AbortController().signal;

function start() {
  const fetch = vi.fn(async () => new Response(null, { status: 502 }));
  vi.stubGlobal('fetch', fetch);
  const open = vi.fn();
  const workspace = {
    stores: {
      settings: { activeId: connection.id, connections: [connection] },
    },
    navigation: { mergeRequests: { open, rememberReviewPosition: vi.fn() } },
    routes: { files: { open } },
  } as unknown as Workspace;
  queryClient.setQueryData(
    gitlabProjectKey(connection, project.path_with_namespace),
    project,
  );
  const key = mergeRequestDetailKey(connection, project.id, mr.iid);
  const updatedAt = Date.now() - 120_000;
  queryClient.setQueryData(key, mr, { updatedAt });
  return { fetch, open, workspace, key, updatedAt };
}

afterEach(() => {
  queryClient.clear();
  onlineManager.setOnline(true);
  vi.unstubAllGlobals();
});

it.each([false, true])(
  'can open saved MR and file links during an outage (navigator online: %s)',
  async (online) => {
    const { fetch, open, workspace, key, updatedAt } = start();
    onlineManager.setOnline(online);
    await openGitLabLink(workspace, `${base}/merge_requests/12`, signal);
    expect(open).toHaveBeenCalledWith(connection.id, project, mr.iid, mr.title);
    expect(queryClient.getQueryState(key)?.dataUpdatedAt).toBe(updatedAt);
    queryClient.setQueryData(
      repositoryFilesKey(
        gitlabFilesSource(connection, project.id),
        'file',
        'feature/a',
        'src/file.ts',
      ),
      { content: 'saved' },
    );
    await openGitLabLink(
      workspace,
      `${base}/blob/feature/a/src/file.ts#L12`,
      signal,
    );
    expect(open).toHaveBeenLastCalledWith(
      { projectId: '1' },
      {
        mergeQuery: false,
        query: {
          account: 'work',
          branch: 'feature/a',
          file: 'src/file.ts',
          lines: 'L12-12',
        },
      },
    );
    expect(fetch).toHaveBeenCalledTimes(online ? 2 : 0);
  },
);

it('does not use a saved MR for a denied link or another MR', async () => {
  const { fetch, open, workspace } = start();
  fetch.mockResolvedValueOnce(new Response(null, { status: 403 }));
  await expect(
    openGitLabLink(workspace, `${base}/merge_requests/12`, signal),
  ).rejects.toThrow('403');
  onlineManager.setOnline(false);
  await expect(
    openGitLabLink(workspace, `${base}/merge_requests/22`, signal),
  ).rejects.toThrow();
  expect(open).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledOnce();
});
