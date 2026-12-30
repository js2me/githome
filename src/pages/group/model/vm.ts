import {
  actionBound,
  compareShallow,
  computed,
  observable,
  observableRef,
  reaction,
} from '@xmob/core';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import { blockedByDeletion } from '@/shared/api/gitlab/endpoints/projects/management-access';
import { createGroupOverviewQuery } from '@/shared/api/gitlab/queries/groups';
import {
  mergeRequestFilterQuery,
  readMergeRequestFilters,
} from '@/shared/lib/gitlab/merge-request-filters';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { GroupSearch } from './group-search';
import { GroupTreeKeyboard } from './tree-keyboard';

export class GroupPageVM extends WorkspaceVM {
  readonly expanded = observable.set<number>();
  readonly keyboard = new GroupTreeKeyboard();
  private lastTreeSearch = '';
  private lastRequestFilters: Record<string, string | null> = {};

  @observableRef accessor overview:
    | ReturnType<GroupPageVM['createOverviewQuery']>
    | undefined;
  readonly search = new GroupSearch(
    this.globals,
    () => this.overview?.data,
    this.unmountSignal,
  );

  @computed get groupId() {
    return this.overview?.data?.group.id ?? null;
  }

  @computed get showingMergeRequests() {
    return this.globals.query.data.tab === 'merge-requests';
  }

  @computed get scopeKey() {
    const connection = this.globals.stores.settings.activeConnection;
    return (
      connection &&
      this.groupId &&
      JSON.stringify([
        connection.id,
        connection.gitlabUrl,
        connection.credentialsRevision,
        this.groupId,
      ])
    );
  }

  @actionBound switchSection(mergeRequests: boolean) {
    const { routes, query, stores } = this.globals;
    const groupPath = routes.group.params?.groupPath;
    const account = stores.settings.activeId;
    if (
      !account ||
      !groupPath ||
      !this.groupId ||
      mergeRequests === this.showingMergeRequests
    )
      return;
    if (mergeRequests) this.lastTreeSearch = this.search.text.trim();
    else {
      const { state, q, author } = query.data;
      this.lastRequestFilters = {
        ...mergeRequestFilterQuery(readMergeRequestFilters(query.data)),
        state: typeof state === 'string' ? state : null,
        q: typeof q === 'string' ? q : null,
        author: typeof author === 'string' ? author : null,
      };
    }
    void routes.group.open(
      { groupPath },
      {
        mergeQuery: false,
        query: {
          ...accountQuery(account),
          ...(mergeRequests
            ? { tab: 'merge-requests', ...this.lastRequestFilters }
            : { inGroup: this.lastTreeSearch || null }),
        },
      },
    );
  }

  get canCreate() {
    const group = this.overview?.data?.group;
    const access = this.overview?.data?.access;
    return (
      !!group &&
      !blockedByDeletion(access) &&
      (access?.createProject !== false || access?.createGroup !== false) &&
      !group.archived &&
      !group.marked_for_deletion_at &&
      !group.marked_for_deletion_on
    );
  }

  protected willMount() {
    this.keyboard.connect(this.unmountSignal);
    this.overview = this.createOverviewQuery();
    reaction(
      () => {
        const connection = this.globals.stores.settings.activeConnection;
        return [
          this.globals.routes.group.params?.groupPath,
          connection?.id,
          connection?.credentialsRevision,
        ] as const;
      },
      () => {
        this.collapseAll();
        this.lastRequestFilters = {};
        this.lastTreeSearch = '';
      },
      { equals: compareShallow, signal: this.unmountSignal },
    );
  }

  @actionBound
  toggleGroup(id: number) {
    if (!this.expanded.delete(id)) this.expanded.add(id);
  }

  @actionBound
  collapseAll() {
    this.expanded.clear();
  }

  private createOverviewQuery() {
    return createGroupOverviewQuery({
      globals: this.globals,
      abortSignal: this.unmountSignal,
      params: () => {
        const groupPath = this.globals.routes.group.params?.groupPath;
        return groupPath ? { groupPath } : false;
      },
    });
  }
}
