import {
  actionBound,
  compareShallow,
  observable,
  observableRef,
  reaction,
} from '@xmob/core';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import { blockedByDeletion } from '@/shared/api/gitlab/endpoints/projects/management-access';
import { createGroupOverviewQuery } from '@/shared/api/gitlab/queries/groups';
import { GroupSearch } from './group-search';
import { GroupTreeKeyboard } from './tree-keyboard';

export class GroupPageVM extends WorkspaceVM {
  readonly expanded = observable.set<number>();
  readonly keyboard = new GroupTreeKeyboard();

  @observableRef accessor overview:
    | ReturnType<GroupPageVM['createOverviewQuery']>
    | undefined;
  readonly search = new GroupSearch(
    this.globals,
    () => this.overview?.data,
    this.unmountSignal,
  );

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
      this.collapseAll,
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
