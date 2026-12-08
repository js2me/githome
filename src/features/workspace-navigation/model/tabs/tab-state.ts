import { compareShallow, reaction } from 'mobx';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import type { Router } from '@/shared/lib/navigation/router';
import type { Workspace } from '../workspace';
import { activeWorkspaceTabId } from '../workspace-tab';

type TabQuery = Router['query']['data'];

export class WorkspaceTabState {
  private readonly queries = new Map<string, TabQuery>();

  constructor(private readonly workspace: Workspace) {}

  start() {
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

  openHome(id = this.workspace.stores.settings.activeSession?.id) {
    this.rememberPosition();
    void this.workspace.routes.home.open(undefined, {
      mergeQuery: false,
      query: id ? accountQuery(id) : {},
    });
  }
}
