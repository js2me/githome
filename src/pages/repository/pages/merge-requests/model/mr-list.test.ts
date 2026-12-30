import { createMemoryHistory, createQueryParams } from 'mobx-location-history';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import {
  createGitlabQuery,
  createInfiniteGitlabQuery,
} from '@/shared/api/gitlab/queries/core/create-query';
import { MrList } from './mr-list';

vi.mock('@/shared/api/gitlab/queries/core/create-query', () => ({
  createGitlabQuery: vi.fn(),
  createInfiniteGitlabQuery: vi.fn(),
}));

const makePage = (start: number, count: number, hasNextPage: boolean) => ({
  items: Array.from({ length: count }, (_, index) => ({
    id: start + index,
    iid: start + index,
  })) as GitLabMergeRequestDC[],
  total: 23,
  page: start === 1 ? 1 : 2,
  hasNextPage,
});

describe('MrList pagination', () => {
  let query: {
    data: { pages: ReturnType<typeof makePage>[] };
    isLoading: boolean;
    isFetching: boolean;
    isFetchingNextPage: boolean;
    hasNextPage: boolean;
    error: Error | null;
    fetchNextPage: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    query = {
      data: { pages: [makePage(1, 20, true)] },
      isLoading: false,
      isFetching: false,
      isFetchingNextPage: false,
      hasNextPage: true,
      error: null,
      fetchNextPage: vi.fn(),
    };
    vi.mocked(createInfiniteGitlabQuery).mockReturnValue(
      query as unknown as ReturnType<typeof createInfiniteGitlabQuery>,
    );
  });

  const fixture = (url = '/repository/1/merge-requests') => {
    const history = createMemoryHistory({ initialEntries: [url] });
    const globals = {
      query: createQueryParams({ history }),
      routes: { mergeRequests: { isOpened: true } },
    };
    const list = new MrList({
      globals: globals as unknown as Workspace,
      unmountSignal: new AbortController().signal,
      projectId: 1,
      selectedProject: null,
      mergeRequestIid: null,
    });
    return { list, globals };
  };

  const createList = (url?: string) => fixture(url).list;

  it('restores the filter from the URL and searches the GitLab list by title or IID', () => {
    const list = createList('/repository/1/merge-requests?state=closed&q=!42');
    const getParams = vi.mocked(createInfiniteGitlabQuery).mock.lastCall![0]
      .params;
    expect(list.searchText).toBe('!42');
    expect(getParams()).toMatchObject({
      query: { state: 'closed', 'iids[]': '42', search: undefined },
    });

    list.setSearchText('fix menu');
    list.setFilter('merged');
    expect(getParams()).toMatchObject({
      query: {
        state: 'merged',
        search: 'fix menu',
        in: 'title',
        'iids[]': undefined,
      },
    });
    list.setSearchText('');
    list.setFilter('opened');
    expect(getParams()).toBeNull();
    const openedParams = vi
      .mocked(createInfiniteGitlabQuery)
      .mock.calls.at(-3)![0].params;
    expect(openedParams()).toMatchObject({
      query: { state: 'opened', search: undefined, 'iids[]': undefined },
    });
  });

  it("restores the author's filter across states and clears the scope when leaving it", () => {
    const list = createList('/repository/1/merge-requests?state=mine&q=!42');
    const mineParams = vi
      .mocked(createInfiniteGitlabQuery)
      .mock.calls.at(-2)![0].params;
    const otherParams = vi.mocked(createInfiniteGitlabQuery).mock.lastCall![0]
      .params;

    expect(list.activeFilter.id).toBe('mine');
    expect(mineParams()).toMatchObject({
      path: '/projects/1/merge_requests',
      query: { scope: 'created_by_me', 'iids[]': '42' },
    });
    expect(mineParams()).not.toHaveProperty('query.state');
    expect(otherParams()).toBeNull();

    list.setFilter('closed');
    expect(otherParams()).toMatchObject({
      query: { state: 'closed', 'iids[]': '42' },
    });
    expect(otherParams()).not.toHaveProperty('query.scope');
  });

  it('keeps the first page while loading more and combines subsequent pages', () => {
    const list = createList();

    expect(list.mergeRequests).toHaveLength(20);
    list.loadMore();
    expect(query.fetchNextPage).toHaveBeenCalledOnce();

    query.isFetching = true;
    query.isFetchingNextPage = true;
    expect(list.isLoading).toBe(false);
    expect(list.showList).toBe(true);
    list.loadMore();
    expect(query.fetchNextPage).toHaveBeenCalledOnce();

    query.isFetching = false;
    query.isFetchingNextPage = false;
    query.data.pages.push(makePage(21, 3, false));
    query.hasNextPage = false;
    expect(list.mergeRequests.map((mr) => mr.iid)).toEqual(
      Array.from({ length: 23 }, (_, index) => index + 1),
    );
    expect(list.canLoadMore).toBe(false);
    list.loadMore();
    expect(query.fetchNextPage).toHaveBeenCalledOnce();
  });

  it('combines the author with title and state without affecting Мои', () => {
    const list = createList(
      '/repository/1/merge-requests?state=closed&q=fix&author=%40alice',
    );
    const getParams = vi.mocked(createInfiniteGitlabQuery).mock.lastCall![0]
      .params;
    const [opened, mine] = vi
      .mocked(createInfiniteGitlabQuery)
      .mock.calls.slice(-3);

    expect(list.appliedAuthor).toBe('alice');
    expect(getParams()).toMatchObject({
      query: { author_username: 'alice', state: 'closed', search: 'fix' },
    });
    list.setFilter('mine');
    expect(list.appliedAuthor).toBeUndefined();
    expect(mine[0].params()).not.toHaveProperty('query.author_username');
    expect(opened[0].params()).toMatchObject({
      query: { author_username: 'alice', state: 'opened', search: 'fix' },
    });

    list.setFilter('merged');
    expect(getParams()).toMatchObject({
      query: { author_username: 'alice', state: 'merged', search: 'fix' },
    });
    list.setAuthor('bob');
    expect(getParams()).toMatchObject({
      query: { author_username: 'bob', state: 'merged', search: 'fix' },
    });
    list.setAuthor();
    expect(list.appliedAuthor).toBeUndefined();
    expect(getParams()).toMatchObject({
      query: { author_username: undefined, state: 'merged', search: 'fix' },
    });
  });

  it('uses the assignee and all states from an incoming list link until cleared', () => {
    const list = createList(
      '/repository/1/merge-requests?state=all&assignee=alice',
    );
    const getParams = vi.mocked(createInfiniteGitlabQuery).mock.lastCall![0]
      .params;
    expect(list.activeFilter.id).toBe('all');
    expect(list.appliedAssignee).toBe('alice');
    expect(getParams()).toMatchObject({
      query: { state: 'all', 'assignee_username[]': 'alice' },
    });
    list.clearAssignee();
    expect(list.appliedAssignee).toBeUndefined();
    expect(getParams()).toMatchObject({
      query: { state: 'all', 'assignee_username[]': undefined },
    });
  });

  it('combines advanced filters with author, tab, number and counters, removing them independently', () => {
    const { list, globals } = fixture(
      '/repository/1/merge-requests?state=merged&q=!42&account=corp&author=alice',
    );
    const [opened, mine, other] = vi
      .mocked(createInfiniteGitlabQuery)
      .mock.calls.slice(-3);
    list.applyFilters({
      reviewer: '@bob',
      assignee: ' @carol ',
      source_branch: 'fix/ui+ux',
      target_branch: 'main',
      milestone: 'Jan 2027',
      labels: ['UI', 'type::bug'],
      draft: 'false',
      order_by: 'title',
      sort: 'asc',
    });
    const query = {
      reviewer_username: 'bob',
      'assignee_username[]': 'carol',
      'iids[]': '42',
      labels: 'UI,type::bug',
      milestone: 'Jan 2027',
      source_branch: 'fix/ui+ux',
      target_branch: 'main',
      draft: false,
      order_by: 'title',
      sort: 'asc',
      per_page: 20,
    };
    expect(list.filterChips).toHaveLength(9);
    expect(other[0].params()).toMatchObject({
      query: { ...query, state: 'merged', author_username: 'alice' },
    });
    expect(opened[0].params()).toMatchObject({
      query: { ...query, state: 'opened', author_username: 'alice' },
    });
    list.setFilter('mine');
    expect(list.appliedAuthor).toBeUndefined();
    expect(mine[0].params()).toMatchObject({
      query: { ...query, scope: 'created_by_me' },
    });
    expect(mine[0].params()).not.toHaveProperty('query.author_username');
    const label = list.filterChips.find((chip) =>
      chip.name.includes('type::bug'),
    )!;
    list.applyFilters({ ...list.filters, ...label.clear });
    expect(mine[0].params()).toMatchObject({
      query: { ...query, labels: 'UI' },
    });
    list.setFilter('merged');
    expect(list.appliedAuthor).toBe('alice');
    list.resetSearch();
    expect(globals.query.data).toEqual({ account: 'corp', state: 'merged' });
    expect(list.searchText).toBe('');
    expect(list.filterChips).toHaveLength(0);
    expect(other[0].params()).toMatchObject({
      query: {
        state: 'merged',
        order_by: 'updated_at',
        sort: 'desc',
        draft: undefined,
      },
    });
  });

  it('normalizes incoming options, ignores unknown ordering and array values and limits changes to the list', () => {
    const { list, globals } = fixture(
      '/repository/1/merge-requests?reviewer[]=%40foo&labels=bug,%20a,bug&draft=true&order_by=bad&sort=invalid',
    );
    expect(list.filters).toMatchObject({
      reviewer: '',
      labels: ['bug', 'a'],
      draft: 'true',
      order_by: 'updated_at',
      sort: 'desc',
    });
    const opened = vi
      .mocked(createInfiniteGitlabQuery)
      .mock.calls.at(-3)![0].params;
    expect(opened()).toMatchObject({
      query: { draft: true, labels: 'bug,a', reviewer_username: undefined },
    });
    globals.routes.mergeRequests.isOpened = false;
    const before = globals.query.data;
    list.applyFilters({ ...list.filters, reviewer: 'alice' });
    list.resetSearch();
    expect(globals.query.data).toEqual(before);
    expect(opened()).toBeNull();
  });

  it('avoids restoring debounced search text after a reset', () => {
    vi.useFakeTimers();
    try {
      const { list, globals } = fixture(
        '/repository/1/merge-requests?account=A&assignee=alex',
      );
      list.setSearchText('pending');
      list.applyFilters({ ...list.filters, reviewer: 'bob' });
      expect(globals.query.data).toMatchObject({
        q: 'pending',
        reviewer: 'bob',
      });
      list.setSearchText('dismiss');
      list.resetSearch();
      vi.advanceTimersByTime(300);
      expect(globals.query.data).toEqual({ account: 'A' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps independent counts for the open and authored lists on any tab', () => {
    const opened = { ...query };
    const mine: typeof query = {
      ...query,
      data: { pages: [] },
      hasNextPage: false,
    };
    vi.mocked(createInfiniteGitlabQuery)
      .mockReturnValueOnce(
        opened as unknown as ReturnType<typeof createInfiniteGitlabQuery>,
      )
      .mockReturnValueOnce(
        mine as unknown as ReturnType<typeof createInfiniteGitlabQuery>,
      );
    const list = createList('/repository/1/merge-requests?state=closed');

    expect(list.getFilterCount('opened')).toBe(23);
    expect(list.getFilterCount('mine')).toBe('—');
    expect(list.getFilterCount('merged')).toBeNull();
    mine.data.pages = [{ ...makePage(1, 0, false), total: 0 }];
    list.setFilter('mine');
    expect(list.getFilterCount('opened')).toBe(23);
    expect(list.getFilterCount('mine')).toBe(0);
    expect(list.mergeRequests).toHaveLength(0);
    list.setFilter('opened');
    expect(list.mergeRequests).toHaveLength(20);
    expect(list.getFilterCount('mine')).toBe(0);
  });

  it('debounces account lookup and stops it when the picker closes', () => {
    vi.useFakeTimers();
    try {
      const list = createList();
      const getParams = vi.mocked(createGitlabQuery).mock.lastCall![0].params;
      expect(getParams()).toBeNull();
      list.toggleAuthorPicker();
      list.setAuthorSearchText('@alice');
      expect(getParams()).toBeNull();
      vi.advanceTimersByTime(250);
      expect(getParams()).toMatchObject({
        path: '/users',
        query: { search: 'alice' },
      });
      list.setAuthorSearchText('Alice Smith');
      expect(getParams()).toBeNull();
      vi.advanceTimersByTime(250);
      expect(getParams()).toMatchObject({ query: { search: 'Alice Smith' } });
      list.closeAuthorPicker();
      expect(getParams()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
