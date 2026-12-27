import { actionBound, compareShallow, reaction } from '@xmob/core';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { upsertRepositoryGroup } from '../repository-nav-group';
import type { Workspace } from '../workspace';
import {
  closeWorkspaceTab,
  isPipelinesNavItem,
  PIPELINES_NAV_KIND,
  type PipelinesNavItem,
  type RepositoryTabTarget,
} from '../workspace-tab';

import {
  createPipelinesTabState,
  type PipelinesTabState,
} from './pipelines-tab-state';

const tabId = ({ connectionId, projectId }: RepositoryTabTarget) =>
  `pipelines:${connectionId}:${projectId}`;

export class PipelinesNavAdapter {
  private readonly states = new Map<string, PipelinesTabState>();

  stateFor(target: RepositoryTabTarget) {
    const id = tabId(target);
    let state = this.states.get(id);
    if (!state) {
      state = createPipelinesTabState();
      this.states.set(id, state);
    }
    return state;
  }

  constructor(private readonly workspace: Workspace) {}

  private get target(): RepositoryTabTarget | null {
    const route = this.workspace.routes.pipelines;
    if (!route.isOpened) return null;
    const connectionId = this.workspace.stores.settings.activeConnection?.id;
    const projectId = Number(route.params?.projectId);
    return connectionId && Number.isSafeInteger(projectId) && projectId > 0
      ? { connectionId, projectId }
      : null;
  }

  get activeItemId() {
    const target = this.target;
    return target ? tabId(target) : null;
  }

  start() {
    const { navTree, repository, settings } = this.workspace.stores;
    const stopConnectionSync = reaction(
      () => settings.connections.map(({ id }) => id),
      (ids) => {
        const connectionIds = new Set(ids);
        const orphaned = new Set(
          navTree.items
            .filter(isPipelinesNavItem)
            .filter(({ payload }) => !connectionIds.has(payload?.connectionId))
            .map(({ id }) => id),
        );
        if (orphaned.size) navTree.removeItems(orphaned);
      },
      { fireImmediately: true, equals: compareShallow },
    );
    const stopRouteSync = reaction(
      () => {
        const target = this.target;
        if (!target) return null;
        const project = repository.project;
        return {
          ...target,
          project: project?.id === target.projectId ? project : null,
        };
      },
      (state) => {
        if (!state) return;
        const { connectionId, projectId, project } = state;
        const payload = { connectionId, projectId };
        const id = tabId(payload);
        const groupId = upsertRepositoryGroup(
          navTree,
          connectionId,
          projectId,
          project?.path_with_namespace,
          project?.namespace?.kind,
          project?.avatar_url,
        );
        if (navTree.items.some((item) => item.id === id)) return;
        const item: PipelinesNavItem = {
          id,
          groupId,
          kind: PIPELINES_NAV_KIND,
          title: '',
          payload,
        };
        navTree.upsertItem(item);
      },
      { fireImmediately: true, equals: compareShallow },
    );
    const stopStates = reaction(
      () => navTree.items,
      (items) => {
        const open = new Set(items.map(({ id }) => id));
        for (const id of this.states.keys())
          if (!open.has(id)) this.states.delete(id);
      },
    );
    return () => {
      stopStates();
      stopRouteSync();
      stopConnectionSync();
    };
  }

  @actionBound
  select(item: PipelinesNavItem) {
    if (item.id === this.activeItemId) return;
    const { connectionId, projectId } = item.payload;
    const { settings } = this.workspace.stores;
    if (!settings.connections.some(({ id }) => id === connectionId)) return;
    this.workspace.navigation.mergeRequests.rememberReviewPosition();
    void this.workspace.routes.pipelines.open(
      { projectId: String(projectId) },
      {
        mergeQuery: false,
        query: {
          ...this.workspace.navigation.tabState.queryFor(item.id),
          ...accountQuery(connectionId),
        },
      },
    );
  }

  @actionBound
  close(item: PipelinesNavItem) {
    closeWorkspaceTab(this.workspace, item, this.activeItemId, () => {
      void this.workspace.routes.repository.open({
        projectId: String(item.payload.projectId),
      });
    });
  }
}
