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

  const createList = (url = '/repository/1/merge-requests') => {
    const history = createMemoryHistory({ initialEntries: [url] });
    return new MrList({
      globals: {
        query: createQueryParams({ history }),
        routes: { mergeRequests: { isOpened: true } },
      } as unknown as Workspace,
      unmountSignal: new AbortController().signal,
      projectId: 1,
      selectedProject: null,
      mergeRequestIid: null,
    });
  };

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
    expect(getParams()).toMatchObject({
      query: { state: 'opened', search: undefined, 'iids[]': undefined },
    });
  });

  it("restores the author's filter across states and clears the scope when leaving it", () => {
    const list = createList('/repository/1/merge-requests?state=mine&q=!42');
    const getParams = vi.mocked(createInfiniteGitlabQuery).mock.lastCall![0]
      .params;

    expect(list.activeFilter.id).toBe('mine');
    expect(getParams()).toMatchObject({
      path: '/projects/1/merge_requests',
      query: { scope: 'created_by_me', 'iids[]': '42' },
    });
    expect(getParams()).not.toHaveProperty('query.state');

    list.setFilter('closed');
    expect(getParams()).toMatchObject({
      query: { state: 'closed', 'iids[]': '42' },
    });
    expect(getParams()).not.toHaveProperty('query.scope');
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

    expect(list.appliedAuthor).toBe('alice');
    expect(getParams()).toMatchObject({
      query: { author_username: 'alice', state: 'closed', search: 'fix' },
    });
    list.setFilter('mine');
    expect(list.appliedAuthor).toBeUndefined();
    expect(getParams()).not.toHaveProperty('query.author_username');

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
