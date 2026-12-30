import { actionBound, computed } from '@xmob/core';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import type { GitLabGroupDC } from '@/shared/api/gitlab/data-contracts';
import {
  createAccountGroupsQuery,
  createGroupByIdQuery,
  type GroupScope,
} from '@/shared/api/gitlab/queries/groups';
import { t } from '@/shared/lib/i18n';
import { isReadUnavailable } from '@/shared/lib/query/transport-error';

import { DirectoryFilter } from './directory-filter';

export const groupTabs = [
  { id: 'participating', labelKey: 'home.myGroups' },
  { id: 'owned', labelKey: 'home.ownedGroups' },
  { id: 'available', labelKey: 'home.allGroups' },
  { id: 'inactiveGroups', labelKey: 'home.archivedAndInactive' },
] as const;

export const isGroupScope = (value: unknown): value is GroupScope =>
  groupTabs.some((tab) => tab.id === value);

export function groupNumber(term: string) {
  if (!/^#?[1-9]\d*$/.test(term)) return;
  const id = Number(term.replace(/^#/, ''));
  return Number.isSafeInteger(id) ? id : undefined;
}

export function matchesGroup(
  group: GitLabGroupDC,
  search: string,
  scope: GroupScope,
) {
  if (!group.full_path || !group.id) return false;
  const inactive = Boolean(
    group.archived ||
      group.marked_for_deletion_at ||
      group.marked_for_deletion_on,
  );
  if (inactive !== (scope === 'inactiveGroups')) return false;
  const path = search.replace(/^\/+|\/+$/g, '').toLowerCase();
  return !path.includes('/') || group.full_path.toLowerCase().includes(path);
}

export class GitlabGroupsList {
  private readonly list;
  private readonly byId;
  readonly filter: DirectoryFilter;

  constructor(
    private readonly globals: Workspace,
    signal: AbortSignal,
  ) {
    this.filter = new DirectoryFilter(globals, 'groups', signal);
    const options = { globals, abortSignal: signal };
    this.list = createAccountGroupsQuery({
      ...options,
      params: () =>
        this.filter.active && !this.id
          ? { scope: this.scope, search: this.filter.search }
          : false,
      queryOptions: { staleTime: 30_000, retry: false },
    });
    this.byId = createGroupByIdQuery({
      ...options,
      params: () => (this.filter.active && this.id ? { id: this.id } : false),
      queryOptions: { staleTime: 30_000, retry: false },
    });
  }
  @computed get scope(): GroupScope {
    const tab = this.globals.query.data.groupTab;
    return isGroupScope(tab) ? tab : 'participating';
  }
  @computed get id() {
    return groupNumber(this.filter.search);
  }
  private get query() {
    return this.id ? this.byId : this.list;
  }
  @computed get loading() {
    return this.filter.pending || (this.query.isLoading && !this.unavailable);
  }
  @computed get loadingMore() {
    return !this.id && this.list.isFetchingNextPage;
  }
  @computed get canLoadMore() {
    return (
      !this.id &&
      !this.loading &&
      this.list.hasNextPage &&
      !this.list.isFetching &&
      !isReadUnavailable(this.list)
    );
  }
  @computed get unavailable() {
    return !this.query.data && isReadUnavailable(this.query);
  }
  @computed get error() {
    const error = this.query.error;
    return this.unavailable
      ? t('connection.notSaved')
      : error instanceof Error
        ? error.message
        : error
          ? t('group.couldNotLoadTheGroup')
          : undefined;
  }
  @computed get groups() {
    if (this.filter.pending) return [];
    if (this.id) {
      const group = this.byId.data;
      return group?.id === this.id && group.full_path ? [group] : [];
    }
    return (this.list.data?.pages ?? [])
      .flatMap((page) => page.items)
      .filter((group) => matchesGroup(group, this.filter.search, this.scope));
  }
  @actionBound apply(scope: GroupScope) {
    this.filter.apply({ groupTab: scope === 'participating' ? null : scope });
  }
  @actionBound loadMore() {
    if (this.canLoadMore) void this.list.fetchNextPage();
  }
  @actionBound open(group: GitLabGroupDC) {
    this.globals.navigation.tabState.rememberPosition();
    void this.globals.routes.group.open(
      { groupPath: group.full_path },
      { mergeQuery: false },
    );
  }
}
