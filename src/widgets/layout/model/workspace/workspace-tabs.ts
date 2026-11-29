import { actionBound, computed } from 'mobx';
import {
  isMergeRequestNavItem,
  isRepositoryNavGroup,
  WorkspaceVM,
} from '@/features/workspace-navigation';

import { WorkbenchTabFocus } from '@/shared/ui/workbench/model/tab-focus';

export class WorkspaceTabsVM extends WorkspaceVM {
  readonly tabFocus = new WorkbenchTabFocus();

  didUnmount() {
    this.tabFocus.dispose();
  }

  @computed
  get items() {
    return this.globals.stores.navTree.items.filter(isMergeRequestNavItem);
  }

  @computed
  get repositoriesByGroupId() {
    return new Map(
      this.globals.stores.navTree.groups
        .filter(isRepositoryNavGroup)
        .map((group) => [group.id, group]),
    );
  }

  @actionBound
  openHome() {
    this.globals.navigation.mergeRequests.rememberReviewPosition();
    void this.globals.routes.home.open();
  }
}
