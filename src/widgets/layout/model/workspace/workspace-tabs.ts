import { actionBound, computed } from 'mobx';
import {
  isRepositoryNavGroup,
  isWorkspaceTab,
  WorkspaceVM,
} from '@/features/workspace-navigation';

import { WorkbenchTabFocus } from '@/shared/ui/workbench/model/tab-focus';

export class WorkspaceTabsVM extends WorkspaceVM {
  readonly tabFocus = new WorkbenchTabFocus();

  willMount() {
    this.tabFocus.connectShortcuts(window, this.unmountSignal);
  }

  didUnmount() {
    this.tabFocus.dispose();
  }

  @computed
  get items() {
    return this.globals.stores.navTree.items.filter(isWorkspaceTab);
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
