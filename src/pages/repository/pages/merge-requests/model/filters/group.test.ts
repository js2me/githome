import { createMemoryHistory, createQueryParams } from 'mobx-location-history';
import { expect, it, vi } from 'vitest';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import { buildGitlabPath } from '@/shared/api/gitlab/client';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import { createInfiniteGitlabQuery } from '@/shared/api/gitlab/queries/core/create-query';
import { MrList } from '../mr-list';

vi.mock('@/shared/api/gitlab/queries/core/create-query', () => ({
  createGitlabQuery: vi.fn(),
  createInfiniteGitlabQuery: vi.fn(() => ({
    data: { pages: [{ total: 41, items: [] }] },
  })),
}));

function fixture() {
  const initial =
    '/group/team?tab=merge-requests&account=corp&state=all&source_project_id=3&non_archived=false&q=!14&author=kim&scope=assigned_to_me&search_in=description';
  const history = createMemoryHistory({ initialEntries: [initial] });
  const open = vi.fn();
  const globals = {
    query: createQueryParams({ history }),
    stores: { settings: { activeId: 'corp' } },
    routes: {
      group: { isOpened: true },
      mergeRequests: { isOpened: false },
      mergeRequest: { open },
    },
  };
  vi.mocked(createInfiniteGitlabQuery).mockClear();
  const list = new MrList({
    globals: globals as unknown as Workspace,
    projectId: null,
    groupId: 12,
    selectedProject: null,
    mergeRequestIid: null,
    unmountSignal: new AbortController().signal,
  });
  const options = vi.mocked(createInfiniteGitlabQuery).mock.lastCall![0];
  const url = () => {
    const params = options.params();
    return params
      ? new URL(
          buildGitlabPath(params.path, params.query),
          'https://gitlab.test',
        )
      : null;
  };
  return { globals, list, url, open };
}

it('loads one active group list and treats numbers as search terms without project-only iids[]', () => {
  const { list, url, globals } = fixture();
  expect(createInfiniteGitlabQuery).toHaveBeenCalledOnce();
  expect(url()?.pathname).toBe('/groups/12/merge_requests');
  expect(Object.fromEntries(url()!.searchParams)).toEqual({
    source_project_id: '3',
    non_archived: 'false',
    state: 'all',
    scope: 'assigned_to_me',
    search: '!14',
    in: 'description',
    author_username: 'kim',
    order_by: 'updated_at',
    sort: 'desc',
    per_page: '20',
  });
  expect(list.getFilterCount('all')).toBe(41);
  expect(list.getFilterCount('mine')).toBeNull();
  list.setFilter('mine');
  expect(url()?.searchParams.get('scope')).toBe('created_by_me');
  expect(url()?.searchParams.has('author_username')).toBe(false);
  list.setFilter('closed');
  expect(url()?.searchParams.get('scope')).toBe('assigned_to_me');
  list.resetSearch();
  expect(globals.query.data).toEqual({
    account: 'corp',
    tab: 'merge-requests',
    state: 'closed',
  });
  expect(url()?.searchParams.has('source_project_id')).toBe(false);
  expect(url()?.searchParams.has('non_archived')).toBe(false);
});

it('routes identical IIDs using the target project and stops all reads and navigation on account or tab changes', () => {
  const { list, url, globals, open } = fixture();
  const select = (project_id?: number) =>
    list.openMergeRequest({
      project_id,
      iid: 17,
      source_project_id: 81,
    } as GitLabMergeRequestDC);
  select();
  select(-1);
  expect(open).not.toHaveBeenCalled();
  for (const id of [1, 2]) {
    select(id);
    expect(open).toHaveBeenLastCalledWith(
      { projectId: String(id), mergeRequestIid: '17' },
      { mergeQuery: false, query: { account: 'corp' } },
    );
  }
  globals.stores.settings.activeId = 'other';
  expect(url()).toBeNull();
  select(3);
  globals.stores.settings.activeId = 'corp';
  globals.query.update({ tab: null }, true);
  const before = globals.query.data;
  expect(url()).toBeNull();
  list.setFilter('opened');
  list.setAuthor('new');
  list.resetSearch();
  select(4);
  expect(globals.query.data).toEqual(before);
  expect(open).toHaveBeenCalledTimes(2);
});
