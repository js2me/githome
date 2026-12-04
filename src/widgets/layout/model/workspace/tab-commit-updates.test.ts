import { environmentManager, isServer } from '@tanstack/query-core';
import { observable, runInAction } from 'mobx';
import { queryClient } from 'mobx-tanstack-query/preset';
import { afterEach, expect, it, vi } from 'vitest';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import type { MergeRequestNavItem } from '@/features/workspace-navigation/model/workspace-tab';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import { getMergeRequestDetail } from '@/shared/api/gitlab/endpoints/merge-requests/get-merge-request-detail';
import { TabCommitUpdates } from './tab-commit-updates';

vi.mock(
  '@/shared/api/gitlab/endpoints/merge-requests/get-merge-request-detail',
  () => ({
    getMergeRequestDetail: vi.fn(),
  }),
);

const lifecycle = new AbortController();

afterEach(() => {
  lifecycle.abort();
  queryClient.clear();
  environmentManager.setIsServer(() => isServer);
  vi.useRealTimers();
  vi.resetAllMocks();
});

it('polls open tabs, ignores metadata and failures, and clears notices on visit', async () => {
  vi.useFakeTimers();
  environmentManager.setIsServer(() => false);
  const account = {
    id: 'gitlab',
    gitlabUrl: 'https://gitlab.test',
    gitToken: 'token',
  };
  const tab = (iid: number): MergeRequestNavItem => ({
    id: String(iid),
    groupId: 'project',
    kind: 'merge-request',
    title: `Review ${iid}`,
    payload: {
      connectionId: account.id,
      projectId: 3,
      projectPath: 'team/demo',
      mergeRequestIid: iid,
    },
  });
  const navTree = observable({ items: [tab(1), tab(2)] });
  const mergeRequests = observable({ activeItemId: '1' });
  const workspace = {
    stores: { navTree, settings: { allConnections: [account] } },
    navigation: {
      mergeRequests,
      issues: { activeItemId: null },
      pipelines: { activeItemId: null },
      forge: { activeItemId: null },
    },
  } as unknown as Workspace;
  let head = 'first';
  let title = 'Initial title';
  let unavailable = false;
  const fetchDetail = vi.mocked(getMergeRequestDetail);
  fetchDetail.mockImplementation(async (_connection, _project, iid) => {
    if (unavailable && iid === 2) throw new Error('Unavailable');
    return {
      title,
      sha: head,
      diff_refs: { head_sha: 'stale-diff-head' },
    } as GitLabMergeRequestDC;
  });

  const updates = new TabCommitUpdates();
  updates.connect(workspace, lifecycle.signal);
  await vi.advanceTimersByTimeAsync(0);
  expect(fetchDetail.mock.calls.map((call) => call[2])).toEqual([1, 2]);
  expect(updates.hasUnread('2')).toBe(false);

  title = 'Edited title';
  await vi.advanceTimersByTimeAsync(60_000);
  expect(fetchDetail).toHaveBeenCalledTimes(4);
  expect(updates.hasUnread('2')).toBe(false);

  head = 'second';
  await vi.advanceTimersByTimeAsync(60_000);
  expect(updates.hasUnread('2')).toBe(true);
  expect(updates.hasUnread('1')).toBe(false);

  unavailable = true;
  await vi.advanceTimersByTimeAsync(60_000);
  expect(updates.hasUnread('2')).toBe(true);

  runInAction(() => {
    mergeRequests.activeItemId = '2';
  });
  expect(updates.hasUnread('2')).toBe(false);

  fetchDetail.mockClear();
  runInAction(() => {
    navTree.items = [tab(1)];
  });
  await vi.advanceTimersByTimeAsync(60_000);
  expect(fetchDetail.mock.calls.map((call) => call[2])).toEqual([1]);

  fetchDetail.mockClear();
  lifecycle.abort();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(fetchDetail).not.toHaveBeenCalled();
});
