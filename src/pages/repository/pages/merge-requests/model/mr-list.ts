import { actionBound, computed, observable, reaction } from '@xmob/core';
import { createRef } from 'yummies/mobx';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import type {
  GitLabMergeRequestDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab/data-contracts';
import {
  createGroupMergeRequestListQuery,
  createMergeRequestAuthorSearchQuery,
  createProjectMergeRequestListQuery,
} from '@/shared/api/gitlab/queries/merge-requests/list';
import {
  type MergeRequestFilters,
  mergeRequestFilterQuery,
  readMergeRequestFilters,
} from '@/shared/lib/gitlab/merge-request-filters';
import { t } from '@/shared/lib/i18n';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { isReadUnavailable } from '@/shared/lib/query/transport-error';
import { mergeRequestChips } from './filters/chips';
import { MrListKeyboard } from './list-keyboard';
import { MrListSwipe } from './list-swipe';

export const MR_FILTERS = [
  {
    id: 'opened',
    labelKey: 'review.open2',
    emptyKey: 'review.noOpenMergeRequestsYet',
  },
  {
    id: 'mine',
    labelKey: 'review.mine',
    emptyKey: 'review.youHaveNotOpenedAnyMergeRequests',
  },
  {
    id: 'merged',
    labelKey: 'review.merged2',
    emptyKey: 'review.noMergedRequestsYet',
  },
  {
    id: 'closed',
    labelKey: 'review.closed2',
    emptyKey: 'review.noClosedMergeRequestsYet',
  },
  {
    id: 'all',
    labelKey: 'issues.state.all',
    emptyKey: 'review.noResultsMatchYourSearch',
  },
] as const;

type MrFilterId = (typeof MR_FILTERS)[number]['id'];

export interface MrListParams {
  globals: Workspace;
  readonly unmountSignal: AbortSignal;
  readonly projectId: number | null;
  readonly groupId?: number | null;
  readonly selectedProject: GitLabProjectDC | null;
  readonly mergeRequestIid: number | null;
}

export class MrList {
  readonly keyboard = new MrListKeyboard();
  readonly swipe = new MrListSwipe((step) => {
    const index = MR_FILTERS.findIndex(({ id }) => id === this.activeFilter.id);
    const next = MR_FILTERS[index + step];
    if (next) this.setFilter(next.id);
  });
  readonly authorFilterTrigger = createRef<HTMLButtonElement>();
  private readonly countedQueries;
  private readonly otherFilterQuery;
  authorSearchQuery;
  @observable accessor searchText: string;
  @observable accessor authorPickerOpen = false;
  @observable accessor authorSearchText = '';
  @observable accessor authorSearchTerm = '';
  private searchTimer?: ReturnType<typeof setTimeout>;
  private authorSearchTimer?: ReturnType<typeof setTimeout>;

  constructor(private params: MrListParams) {
    this.searchText = this.appliedSearch;
    reaction(
      () => this.appliedSearch,
      (search) => {
        clearTimeout(this.searchTimer);
        this.searchText = search;
      },
      { signal: params.unmountSignal },
    );
    params.unmountSignal.addEventListener(
      'abort',
      () => {
        clearTimeout(this.searchTimer);
        clearTimeout(this.authorSearchTimer);
      },
      { once: true },
    );

    const createListQuery = (resolveFilter: () => MrFilterId | null) =>
      createProjectMergeRequestListQuery({
        globals: params.globals,
        abortSignal: params.unmountSignal,
        params: () => {
          const { projectId } = params;
          const filter = resolveFilter();
          if (projectId === null || filter === null || !this.isOpened) {
            return false;
          }

          return {
            projectId,
            search: this.appliedSearch,
            filter,
            authorUsername: filter === 'mine' ? undefined : this.author,
            filters: this.filters,
          };
        },
      });

    // A group can contain thousands of projects. Fetch just the visible state.
    this.countedQueries = params.groupId
      ? undefined
      : {
          opened: createListQuery(() => 'opened'),
          mine: createListQuery(() => 'mine'),
        };
    this.otherFilterQuery = params.groupId
      ? createGroupMergeRequestListQuery({
          globals: params.globals,
          abortSignal: params.unmountSignal,
          params: () =>
            this.isOpened && params.groupId
              ? {
                  groupId: params.groupId,
                  search: this.appliedSearch,
                  filter: this.activeFilter.id,
                  authorUsername: this.appliedAuthor,
                  filters: this.filters,
                }
              : false,
          queryOptions: { staleTime: 0, retry: false },
        })
      : createListQuery(() => {
          const { id } = this.activeFilter;
          return id === 'opened' || id === 'mine' ? null : id;
        });
    this.authorSearchQuery = createMergeRequestAuthorSearchQuery({
      globals: params.globals,
      abortSignal: params.unmountSignal,
      params: () =>
        this.authorPickerOpen &&
        this.isOpened &&
        this.activeFilter.id !== 'mine' &&
        this.authorSearchTerm.length >= 2 &&
        this.authorSearchTerm === this.authorInputTerm
          ? { search: this.authorSearchTerm }
          : false,
    });
  }

  private get isOpened() {
    const { globals, groupId } = this.params;
    if (!groupId) return globals.routes.mergeRequests.isOpened;
    const { account, tab } = globals.query.data;
    return (
      globals.routes.group.isOpened &&
      tab === 'merge-requests' &&
      (!account || account === globals.stores.settings.activeId)
    );
  }

  @computed
  private get author() {
    const author = this.params.globals.query.data.author;
    return typeof author === 'string'
      ? author.trim().replace(/^@/, '') || undefined
      : undefined;
  }

  @computed
  get appliedAuthor() {
    return this.activeFilter.id === 'mine' ? undefined : this.author;
  }

  @computed
  get filters() {
    const filters = readMergeRequestFilters(this.params.globals.query.data);
    if (!this.params.groupId) {
      delete filters.source_project_id;
      delete filters.non_archived;
    }
    return filters;
  }

  @computed
  get searchLabel() {
    const field = this.filters.search_in;
    if (field === 'description') return t('mrExtra.searchDescription');
    if (field === 'title,description') return t('mrExtra.searchBoth');
    return t(
      this.params.groupId
        ? 'mrExtra.searchTitle'
        : 'review.searchMergeRequestsByTitleOrNumber',
    );
  }

  @computed
  get searchPlaceholder() {
    const field = this.filters.search_in;
    if (field === 'description') return t('mrExtra.searchDescriptionShort');
    if (field === 'title,description') return t('mrExtra.searchBothShort');
    return t(this.params.groupId ? 'mrFilters.title' : 'review.titleOrNumber');
  }

  @computed
  get filterChips() {
    return mergeRequestChips(
      this.activeFilter.id === 'mine'
        ? { ...this.filters, scope: undefined }
        : this.filters,
    );
  }

  @computed
  get appliedAssignee() {
    return this.filters.assignee || undefined;
  }

  @actionBound
  clearAssignee() {
    this.applyFilters({ ...this.filters, assignee: '' });
  }

  @actionBound
  applyFilters(filters: MergeRequestFilters) {
    if (!this.isOpened) return;
    clearTimeout(this.searchTimer);
    this.params.globals.query.update(
      {
        ...mergeRequestFilterQuery(filters),
        q: this.searchText.trim() || null,
      },
      true,
    );
  }

  @actionBound
  resetSearch() {
    if (!this.isOpened) return;
    this.closeAuthorPicker();
    clearTimeout(this.searchTimer);
    this.searchText = '';
    this.params.globals.query.update(
      {
        ...mergeRequestFilterQuery(readMergeRequestFilters()),
        q: null,
        author: null,
      },
      true,
    );
  }

  @computed
  get authorInputTerm() {
    return this.authorSearchText.trim().replace(/^@/, '');
  }

  @computed
  get appliedSearch() {
    const search = this.params.globals.query.data.q;
    return typeof search === 'string' ? search.trim() : '';
  }

  @computed
  get activeFilter() {
    const filter = this.params.globals.query.data.state;
    return MR_FILTERS.find(({ id }) => id === filter) ?? MR_FILTERS[0];
  }

  @computed
  private get mergeRequestsQuery() {
    return this.queryForFilter(this.activeFilter.id);
  }

  private queryForFilter(filter: MrFilterId) {
    return this.countedQueries && (filter === 'opened' || filter === 'mine')
      ? this.countedQueries[filter]
      : this.otherFilterQuery;
  }

  getFilterCount(filter: MrFilterId) {
    const alwaysVisible =
      !!this.countedQueries && (filter === 'opened' || filter === 'mine');
    if (!alwaysVisible && filter !== this.activeFilter.id) return null;
    const query = this.queryForFilter(filter);
    const pages = query.data?.pages;
    if (!pages?.length) return alwaysVisible ? '—' : null;
    if (pages[0].total !== null) return pages[0].total;
    const count = pages.reduce((sum, page) => sum + page.items.length, 0);
    return query.hasNextPage ? `${count}+` : count;
  }

  @computed
  get pages() {
    return this.mergeRequestsQuery.data?.pages ?? [];
  }

  @computed
  get mergeRequests(): GitLabMergeRequestDC[] {
    return this.pages.flatMap((page) => page.items);
  }

  @computed
  get isLoading() {
    return this.mergeRequestsQuery.isLoading && !this.notCached;
  }

  @computed
  get notCached() {
    return (
      !this.mergeRequestsQuery.data &&
      isReadUnavailable(this.mergeRequestsQuery)
    );
  }

  @computed
  get isFetchingNextPage() {
    return this.mergeRequestsQuery.isFetchingNextPage;
  }

  @computed
  get isFetching() {
    return this.mergeRequestsQuery.isFetching;
  }

  @computed
  get canLoadMore() {
    return (
      this.mergeRequestsQuery.hasNextPage &&
      !this.isLoading &&
      !isReadUnavailable(this.mergeRequestsQuery)
    );
  }

  @computed
  get errorMessage() {
    const error = this.mergeRequestsQuery.error;
    if (!error || isReadUnavailable(this.mergeRequestsQuery)) {
      return null;
    }

    return error instanceof Error
      ? error.message
      : t('review.couldNotLoadMergeRequests');
  }

  @computed
  get selectedMergeRequestIid() {
    return this.params.mergeRequestIid;
  }

  @computed
  get showLoadError() {
    return Boolean(this.errorMessage) && !this.isLoading;
  }

  @computed
  get showEmptyListMessage() {
    return (
      !this.notCached &&
      !this.isLoading &&
      !this.errorMessage &&
      this.mergeRequests.length === 0
    );
  }

  @computed
  get showList() {
    return this.mergeRequests.length > 0;
  }

  @actionBound
  setSearchText(value: string) {
    this.searchText = value;
    clearTimeout(this.searchTimer);
    if (value.trim()) {
      this.searchTimer = setTimeout(this.applySearch, 250);
    } else {
      this.applySearch();
    }
  }

  @actionBound
  applySearch() {
    if (this.searchText.trim() !== this.appliedSearch) {
      this.setFilter(this.activeFilter.id);
    }
  }

  @actionBound
  setFilter(id: MrFilterId) {
    clearTimeout(this.searchTimer);
    if (!this.isOpened) return;
    if (id === 'mine') this.closeAuthorPicker();
    this.params.globals.query.update(
      {
        state: id === 'opened' ? null : id,
        q: this.searchText.trim() || null,
      },
      true,
    );
  }

  @actionBound
  toggleAuthorPicker() {
    if (this.authorPickerOpen) this.closeAuthorPicker();
    else this.authorPickerOpen = true;
  }

  @actionBound
  closeAuthorPicker() {
    this.authorPickerOpen = false;
    this.authorSearchText = '';
    this.authorSearchTerm = '';
    clearTimeout(this.authorSearchTimer);
  }

  @actionBound
  setAuthorSearchText(value: string) {
    this.authorSearchText = value;
    clearTimeout(this.authorSearchTimer);
    this.authorSearchTimer = setTimeout(this.applyAuthorSearch, 250);
  }

  @actionBound
  private applyAuthorSearch() {
    this.authorSearchTerm = this.authorInputTerm;
  }

  focusAuthorSearch(input: HTMLInputElement | null) {
    input?.focus();
  }

  @actionBound
  selectAuthor(username?: string) {
    this.setAuthor(username);
    this.authorFilterTrigger.current?.focus();
  }

  @actionBound
  setAuthor(username?: string) {
    this.closeAuthorPicker();
    if (!this.isOpened) return;
    this.params.globals.query.update({ author: username || null }, true);
  }

  @actionBound
  retry() {
    if (this.mergeRequestsQuery.isFetchNextPageError) {
      this.loadMore();
    } else {
      void this.mergeRequestsQuery.refetch();
    }
  }

  @actionBound
  loadMore() {
    if (this.canLoadMore && !this.isFetching) {
      void this.mergeRequestsQuery.fetchNextPage();
    }
  }

  @actionBound
  openMergeRequest(mergeRequest: GitLabMergeRequestDC) {
    const projectId = this.params.groupId
      ? mergeRequest.project_id
      : this.params.projectId;
    const project = this.params.selectedProject;
    const connectionId = this.params.globals.stores.settings.activeId;
    if (
      !projectId ||
      !Number.isSafeInteger(projectId) ||
      projectId <= 0 ||
      !connectionId ||
      !this.isOpened
    ) {
      return;
    }

    if (!project) {
      void this.params.globals.routes.mergeRequest.open(
        {
          projectId: String(projectId),
          mergeRequestIid: String(mergeRequest.iid),
        },
        { mergeQuery: false, query: accountQuery(connectionId) },
      );
      return;
    }

    this.params.globals.navigation.mergeRequests.open(
      connectionId,
      project,
      mergeRequest.iid,
      mergeRequest.title,
    );
  }
}
