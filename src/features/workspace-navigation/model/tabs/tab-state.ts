import { compareShallow, reaction } from '@xmob/core';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import type { Router } from '@/shared/lib/navigation/router';
import type { Workspace } from '../workspace';
import { activeWorkspaceTabId } from '../workspace-tab';
import { currentPageTabId, isPageTab } from './page-tab';

type TabQuery = Router['query']['data'];

export class WorkspaceTabState {
  private readonly queries = new Map<string, TabQuery>();

  constructor(private readonly workspace: Workspace) {}

  start() {
    reaction(
      () => this.workspace.stores.settings.allConnections.map(({ id }) => id),
      (ids) => {
        const { navTree } = this.workspace.stores;
        const removed = navTree.items
          .filter(isPageTab)
          .filter((tab) => !ids.includes(tab.payload.connectionId));
        if (removed.length)
          navTree.removeItems(new Set(removed.map((tab) => tab.id)));
      },
      { fireImmediately: true },
    );
    // Detail routes register their own richer tab once visited.
    reaction(
      () => {
        const page = currentPageTabId(this.workspace);
        return page && activeWorkspaceTabId(this.workspace) !== page
          ? page
          : null;
      },
      (id) => {
        if (id) this.workspace.stores.navTree.removeItem(id);
      },
      { fireImmediately: true },
    );
    reaction(
      () => ({
        id: activeWorkspaceTabId(this.workspace),
        accountId: this.workspace.stores.settings.activeSession?.id,
        query: this.workspace.query.data,
      }),
      ({ id, accountId, query }, previous) => {
        if (id) this.queries.set(id, query);
        // A normal page link (e.g. MR → Files → MR) shouldn't restore tab scroll.
        if (
          previous?.id &&
          previous.id !== id &&
          ((id && id !== this.workspace.navigation.files.activeItemId) ||
            accountId !== previous.accountId)
        )
          this.rememberPosition(previous.id);
      },
      { fireImmediately: true, equals: compareShallow },
    );
    reaction(
      () => this.workspace.stores.navTree.items,
      (items) => {
        const open = new Set(items.map(({ id }) => id));
        for (const id of this.queries.keys())
          if (!open.has(id)) this.queries.delete(id);
      },
    );
  }

  queryFor(id: string) {
    return this.queries.get(id);
  }

  rememberPosition(id = activeWorkspaceTabId(this.workspace)) {
    if (!id) return;
    this.workspace.navigation.mergeRequests.rememberReviewPosition(id);
    this.workspace.navigation.forge.rememberReviewPosition(id);
  }

  get switchedConnection() {
    if (!this.workspace.routes.home.isOpened) return null;
    const active = this.workspace.stores.settings.activeConnection;
    const state = this.workspace.history.location.state as {
      switchedAccountId?: string;
    } | null;
    return active && state?.switchedAccountId === active.id ? active : null;
  }

  openHome(
    id = this.workspace.stores.settings.activeSession?.id,
    options?: { accountSwitch: boolean },
  ) {
    this.rememberPosition();
    void this.workspace.routes.home.open(undefined, {
      mergeQuery: false,
      state: options?.accountSwitch ? { switchedAccountId: id } : undefined,
      query: id ? accountQuery(id) : {},
    });
  }
}
