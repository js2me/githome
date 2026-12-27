import { actionBound, computed, reaction } from '@xmob/core';
import { isRepositoryNavGroup } from '@/features/workspace-navigation/model/repository-nav-group';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import {
  isForgeWorkspaceTab,
  isWorkspaceTab,
  selectWorkspaceTab,
} from '@/features/workspace-navigation/model/workspace-tab';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { WorkbenchTabFocus } from '@/shared/ui/workbench/model/tab-focus';
import { WorkspaceTabMenu } from './workspace-tab-menu';

export class WorkspaceTabsVM extends WorkspaceVM {
  readonly tabFocus = new WorkbenchTabFocus(
    window.githomeDesktop?.platform === 'darwin',
  );
  readonly tabMenu = new WorkspaceTabMenu();

  willMount() {
    this.tabFocus.connectShortcuts(window, this.unmountSignal);
    this.tabMenu.connect(window, this.unmountSignal);
    reaction(
      () => {
        const tab = this.tabMenu.context?.tab;
        return tab && !this.items.some(({ id }) => id === tab.id);
      },
      (removed) => {
        if (removed) this.tabMenu.close();
      },
      { signal: this.unmountSignal },
    );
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
    this.globals.navigation.tabState.openHome();
  }

  @actionBound
  openTabRepository() {
    const tab = this.tabMenu.context?.tab;
    if (!tab || tab.kind === 'page') return;
    this.tabMenu.close(true);
    const { navigation, routes } = this.globals;
    navigation.tabState.rememberPosition();
    if (isForgeWorkspaceTab(tab)) {
      navigation.forge.selectRepository(tab.payload);
      return;
    }
    const { projectId, connectionId } = tab.payload;
    void routes.repository.open(
      { projectId: String(projectId) },
      { mergeQuery: false, query: accountQuery(connectionId) },
    );
  }

  @actionBound
  closeOtherTabs() {
    const tab = this.tabMenu.context?.tab;
    if (!tab) return;
    const others = this.items.filter(({ id }) => id !== tab.id);
    this.tabMenu.close(true);
    if (!others.length) return;
    selectWorkspaceTab(this.globals, tab);
    this.globals.stores.navTree.removeItems(
      new Set(others.map(({ id }) => id)),
    );
  }
}
