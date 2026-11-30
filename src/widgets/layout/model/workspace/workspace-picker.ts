import { actionBound, computed, observable } from 'mobx';
import {
  buildWorkspaceTree,
  isMergeRequestNavItem,
  isWorkspaceTab,
  WorkspaceVM,
} from '@/features/workspace-navigation';
import { WorkbenchPickerModel } from '@/shared/ui/workbench/model/picker';
import { createWorkspaceReviewQuery } from './review-query';

export class WorkspacePickerVM extends WorkspaceVM {
  readonly picker = new WorkbenchPickerModel();
  readonly collapsed = observable.set<string>();
  private readonly reviews = createWorkspaceReviewQuery(
    this.globals,
    this.unmountSignal,
    () =>
      this.picker.expanded ? this.items.filter(isMergeRequestNavItem) : [],
  );

  @computed
  get items() {
    return this.globals.stores.navTree.items.filter(isWorkspaceTab);
  }

  @computed
  get branches() {
    return buildWorkspaceTree(this.globals.stores.navTree);
  }

  reviewFor(itemId: string) {
    return this.reviews.data?.[itemId];
  }

  @actionBound
  toggleBranch(id: string) {
    if (!this.collapsed.delete(id)) this.collapsed.add(id);
  }

  willMount() {
    this.picker.connect(() => this.items.length, this.unmountSignal);
  }
}
