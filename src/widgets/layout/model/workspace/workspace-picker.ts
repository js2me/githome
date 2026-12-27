import { actionBound, computed, observable } from '@xmob/core';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import {
  isForgePullRequestNavItem,
  isMergeRequestNavItem,
  isWorkspaceTab,
} from '@/features/workspace-navigation/model/workspace-tab';
import { buildWorkspaceTree } from '@/features/workspace-navigation/model/workspace-tree';
import { WorkbenchPickerModel } from '@/shared/ui/workbench/model/picker';
import { createWorkspaceReviewQuery } from './review-query';
import {
  workspaceRepositoryPath,
  workspaceTabTitle,
} from './workspace-tab-title';

export class WorkspacePickerVM extends WorkspaceVM {
  readonly picker = new WorkbenchPickerModel();
  readonly collapsed = observable.set<string>();
  readonly reviewFor = createWorkspaceReviewQuery(
    this.globals.stores,
    this.unmountSignal,
    () => this.picker.expanded,
  );

  @computed
  get items() {
    return this.globals.stores.navTree.items.filter(isWorkspaceTab);
  }

  @computed
  get mobileTabs() {
    const { navTree, settings } = this.globals.stores;
    const groups = new Map(navTree.groups.map(({ id, title }) => [id, title]));
    const accounts = new Map(
      settings.connectionOptions.map(({ id, label }) => [id, label]),
    );
    return this.items.map((item) => {
      const number = isMergeRequestNavItem(item)
        ? `!${item.payload.mergeRequestIid}`
        : isForgePullRequestNavItem(item)
          ? `#${item.payload.number}`
          : undefined;
      const project = workspaceRepositoryPath(item, groups.get(item.groupId));
      const account = accounts.get(item.payload.connectionId);
      const details = [number, project, accounts.size > 1 && account]
        .filter(Boolean)
        .join(' · ');
      const title = workspaceTabTitle(item);
      const search = `${title} ${details} ${account ?? ''}`.toLowerCase();
      return { item, details, search };
    });
  }

  @computed
  get matchingTabs() {
    const filter = this.picker.filter.trim().toLowerCase();
    if (!filter) return this.mobileTabs;
    const words = filter.split(/\s+/);
    return this.mobileTabs.filter(({ search }) =>
      words.every((word) => search.includes(word)),
    );
  }

  @computed
  get treeItems() {
    return this.picker.filter
      ? this.matchingTabs.map(({ item }) => item)
      : this.items;
  }

  @computed
  get branches() {
    return buildWorkspaceTree({
      groups: this.globals.stores.navTree.groups,
      items: this.treeItems,
    });
  }

  @actionBound
  toggleBranch(id: string) {
    if (!this.collapsed.delete(id)) this.collapsed.add(id);
  }

  willMount() {
    this.picker.connect(() => this.items.length, this.unmountSignal);
  }
}
