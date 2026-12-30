import { actionBound, computed, reaction } from '@xmob/core';
import { isRepositoryNavGroup } from '@/features/workspace-navigation/model/repository-nav-group';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import {
  isForgeWorkspaceTab,
  isWorkspaceTab,
  selectWorkspaceTab,
} from '@/features/workspace-navigation/model/workspace-tab';
import { localCopiesApi } from '@/shared/lib/local-copies/platform';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { WorkbenchTabFocus } from '@/shared/ui/workbench/model/tab-focus';
import { WorkspaceTabMenu } from './workspace-tab-menu';
import { workspaceRepositoryPath } from './workspace-tab-title';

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

  @computed
  get closePrompt() {
    const request = this.globals.navigation.files.queues.pending;
    if (!request) return undefined;
    const accounts = this.globals.stores.settings.connectionOptions;
    const rows = request.queues.map((queue) => {
      const item = this.items.find(({ id }) => id === queue.tab);
      const repository = item
        ? workspaceRepositoryPath(
            item,
            this.repositoriesByGroupId.get(item.groupId)?.title,
          )
        : undefined;
      const account =
        accounts.length > 1 &&
        accounts.find(({ id }) => id === item?.payload.connectionId)?.label;
      return { ...queue, repository, account };
    });
    return { rows, others: request.others };
  }

  @actionBound
  discardQueues() {
    this.globals.navigation.files.queues.confirm();
    this.tabFocus.restoreFocus(document.body);
  }

  @actionBound
  openHome() {
    this.globals.navigation.tabState.openHome();
  }

  @computed
  get canOpenLocalRepositories() {
    const api = localCopiesApi();
    return Boolean(
      api?.entries && api.sync && this.globals.stores.settings.activeConnection,
    );
  }

  @actionBound
  openLocalRepositories() {
    const id = this.globals.stores.settings.activeConnection?.id;
    if (!id || this.globals.routes.localRepositories.isOpened) return;
    this.globals.navigation.tabState.rememberPosition();
    void this.globals.routes.localRepositories.open(undefined, {
      mergeQuery: false,
      query: accountQuery(id),
    });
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
    const others = new Set(
      this.items.filter(({ id }) => id !== tab.id).map(({ id }) => id),
    );
    this.tabMenu.close(true);
    if (!others.size) return;
    this.globals.navigation.files.queues.requestClose(
      others,
      () => {
        const keep = this.items.find(({ id }) => id === tab.id);
        if (!keep) return;
        selectWorkspaceTab(this.globals, keep);
        this.globals.stores.navTree.removeItems(others);
      },
      true,
    );
  }
}
