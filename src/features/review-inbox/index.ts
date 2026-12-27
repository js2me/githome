import { actionBound, computed, observable } from '@xmob/core';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import { createConnectionUserIdQuery } from '@/shared/api/gitlab/queries/connection-profile-query';
import {
  createInboxRequestsQuery,
  type InboxRequest,
  type InboxScope,
} from '@/shared/api/gitlab/queries/merge-requests/review/inbox';
import {
  isReadUnavailable,
  isTransportError,
} from '@/shared/lib/query/transport-error';
import { appStorage } from '@/shared/lib/storage';
import {
  type MergeReadiness,
  mergeReadinessOf,
  summarizeMergeReadiness,
} from './model/merge-readiness';

export type InboxRow = InboxRequest & { projectPath: string };

const numberFrom = (term: string) => /^!?([1-9]\d*)$/.exec(term)?.[1];
const inboxScopeKey = appStorage.key<InboxScope>(
  'gitlab-inbox-scope',
  'reviewer',
);

export class ReviewInbox {
  @observable accessor filter = '';
  @observable private accessor remoteTerm = '';
  @observable private accessor selectedMergeStatus: {
    connectionId: string;
    status: MergeReadiness;
  } | null = null;

  readonly userQuery;
  readonly query;
  private readonly searchQuery;
  private searchTimer?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly globals: Workspace,
    abortSignal: AbortSignal,
    private readonly projectPath?: (projectId: number) => string | undefined,
  ) {
    this.userQuery = createConnectionUserIdQuery(
      () => globals.stores.settings.activeConnection,
      abortSignal,
    );
    const paramsFor = (term = '') => ({
      term,
      scope: this.scope,
      reviewerId: this.userQuery.data,
    });
    this.query = createInboxRequestsQuery({
      globals,
      abortSignal,
      params: () => paramsFor(),
      queryOptions: { staleTime: 30_000 },
    });
    this.searchQuery = createInboxRequestsQuery({
      globals,
      abortSignal,
      params: () => (this.remoteTerm ? paramsFor(this.remoteTerm) : null),
      queryOptions: { staleTime: 30_000 },
    });
    abortSignal.addEventListener(
      'abort',
      () => clearTimeout(this.searchTimer),
      { once: true },
    );
  }

  @computed
  get scope(): InboxScope {
    return inboxScopeKey.value === 'author' ? 'author' : 'reviewer';
  }

  @computed
  get resultQuery() {
    return this.remoteTerm && this.remoteTerm === this.filter.trim()
      ? this.searchQuery
      : this.query;
  }

  @computed
  private get searchPages() {
    const filter = this.filter.trim().toLowerCase();
    const iid = numberFrom(filter);
    const seen = new Set<string>();
    const pages = this.query.data?.pages ?? [];
    const matching = (items: InboxRequest[]) =>
      items.flatMap((request) => {
        const key = `${request.project_id}!${request.iid}`;
        if (seen.has(key)) return [];
        const projectPath =
          request.references?.full?.replace(/!\d+$/, '') ||
          this.projectPath?.(request.project_id) ||
          `#${request.project_id}`;
        const match =
          !filter ||
          (iid
            ? String(request.iid) === iid
            : request.title.toLowerCase().includes(filter) ||
              projectPath.toLowerCase().includes(filter));
        if (!match) return [];
        seen.add(key);
        return [{ ...request, projectPath }];
      });

    const result = pages.map(({ page, items }) => ({
      page,
      items: matching(items),
    }));
    if (this.resultQuery === this.searchQuery) {
      result.push(
        ...(this.searchQuery.data?.pages ?? []).map(({ page, items }) => ({
          page: -page,
          items: matching(items),
        })),
      );
    }
    return result;
  }

  @computed
  get mergeStatusFilter(): MergeReadiness | null {
    const selection = this.selectedMergeStatus;
    return this.scope === 'author' &&
      selection &&
      selection.connectionId === this.globals.stores.settings.activeId
      ? selection.status
      : null;
  }

  @computed
  get mergeSummary() {
    return this.scope === 'author'
      ? summarizeMergeReadiness(this.searchPages.flatMap(({ items }) => items))
      : null;
  }

  @computed
  get pages() {
    const status = this.mergeStatusFilter;
    return status
      ? this.searchPages.map(({ page, items }) => ({
          page,
          items: items.filter((row) => mergeReadinessOf(row) === status),
        }))
      : this.searchPages;
  }

  @computed
  get hasRequests() {
    return this.pages.some((page) => page.items.length > 0);
  }

  @computed
  get isLoading() {
    return (
      this.resultQuery.isLoading ||
      (Boolean(this.filter.trim()) && this.filter.trim() !== this.remoteTerm) ||
      (this.scope === 'reviewer' && this.userQuery.isLoading)
    );
  }

  @computed
  get notCached() {
    return (
      !this.resultQuery.data &&
      !this.hasRequests &&
      (isReadUnavailable(this.resultQuery) ||
        (this.scope === 'reviewer' &&
          !this.userQuery.data &&
          isReadUnavailable(this.userQuery)))
    );
  }

  @computed
  get canLoadMore() {
    return (
      !this.error &&
      this.resultQuery.hasNextPage &&
      !isReadUnavailable(this.resultQuery)
    );
  }

  @computed
  get error() {
    const error =
      this.resultQuery.error ||
      (this.scope === 'reviewer' && this.userQuery.error);
    return isTransportError(error) ? null : error;
  }

  @actionBound
  setFilter(filter: string) {
    clearTimeout(this.searchTimer);
    this.filter = filter;
    if (!filter.trim()) this.remoteTerm = '';
    else this.searchTimer = setTimeout(() => this.applyFilter(filter), 230);
  }

  @actionBound
  private applyFilter(filter: string) {
    this.remoteTerm = filter.trim();
  }

  @actionBound
  setScope(scope: InboxScope) {
    if (scope !== this.scope) this.selectedMergeStatus = null;
    inboxScopeKey.value = scope;
  }

  @actionBound
  setMergeStatusFilter(status: MergeReadiness | null) {
    const connectionId = this.globals.stores.settings.activeId;
    this.selectedMergeStatus =
      this.scope === 'author' &&
      connectionId &&
      status &&
      status !== this.mergeStatusFilter
        ? { connectionId, status }
        : null;
  }

  @actionBound
  loadMore() {
    const query = this.resultQuery;
    if (query.hasNextPage && !query.isFetching) void query.fetchNextPage();
  }

  @actionBound
  retry() {
    const query = this.resultQuery;
    if (this.scope === 'reviewer' && this.userQuery.error) {
      void this.userQuery.refetch();
    } else if (query.isFetchNextPageError) {
      this.loadMore();
    } else {
      void query.refetch();
    }
  }

  @actionBound
  openRequest(request: InboxRow) {
    const connectionId = this.globals.stores.settings.activeId;
    if (!connectionId) return;

    this.globals.navigation.mergeRequests.open(
      connectionId,
      { id: request.project_id, path_with_namespace: request.projectPath },
      request.iid,
      request.title,
    );
  }
}
