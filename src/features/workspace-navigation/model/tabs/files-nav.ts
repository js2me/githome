import { compareShallow, reaction } from '@xmob/core';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { upsertRepositoryGroup } from '../repository-nav-group';
import type { Workspace } from '../workspace';
import {
  closeWorkspaceTab,
  FILES_NAV_KIND,
  type FilesNavItem,
  isFilesNavItem,
  isForgeWorkspaceTab,
} from '../workspace-tab';
import { FileTabQueues } from './file-tab-queues';

const tabId = (target: FilesNavItem['payload']) =>
  JSON.stringify([
    FILES_NAV_KIND,
    target.connectionId,
    ...('owner' in target
      ? [target.owner.toLowerCase(), target.repo.toLowerCase()]
      : [target.projectId]),
  ]);

export class FilesNavAdapter {
  readonly queues = new FileTabQueues();

  constructor(private readonly workspace: Workspace) {}

  private get target(): FilesNavItem['payload'] | null {
    const { routes, query, stores } = this.workspace;
    const { settings } = stores;
    if (routes.files.isOpened) {
      const connectionId = settings.activeConnection?.id;
      const projectId = Number(routes.files.params?.projectId);
      if (connectionId && Number.isSafeInteger(projectId) && projectId > 0)
        return { connectionId, projectId };
    }
    const params = routes.forgeRepository.params;
    if (
      routes.forgeRepository.isOpened &&
      query.data.view === 'files' &&
      params &&
      settings.activeSession?.id === params.connectionId &&
      settings.activeSession.github
    )
      return params;
    return null;
  }

  get activeItemId() {
    const target = this.target;
    return target && tabId(target);
  }

  start() {
    const { navTree, repository, settings } = this.workspace.stores;
    reaction(
      () => settings.allConnections,
      (connections) => {
        const ids = new Set(connections.map(({ id }) => id));
        const orphaned = navTree.items
          .filter(isFilesNavItem)
          .filter(({ payload }) => !ids.has(payload.connectionId))
          .map(({ id }) => id);
        if (orphaned.length) navTree.removeItems(new Set(orphaned));
      },
      { fireImmediately: true },
    );
    reaction(
      () => {
        const target = this.target;
        if (!target) return null;
        const project = 'projectId' in target ? repository.project : null;
        return {
          ...target,
          project:
            'projectId' in target && project?.id === target.projectId
              ? project
              : null,
        };
      },
      (state) => {
        if (!state) return;
        const { project, ...payload } = state;
        const id = tabId(payload);
        const groupId =
          'projectId' in payload
            ? upsertRepositoryGroup(
                navTree,
                payload.connectionId,
                payload.projectId,
                project?.path_with_namespace,
                project?.namespace?.kind,
                project?.avatar_url,
              )
            : '';
        if (!navTree.items.some((item) => item.id === id))
          navTree.upsertItem({
            id,
            groupId,
            kind: FILES_NAV_KIND,
            title: '',
            payload,
          });
      },
      { fireImmediately: true, equals: compareShallow },
    );
  }

  select(item: FilesNavItem) {
    if (item.id === this.activeItemId) return;
    const { routes, navigation, stores } = this.workspace;
    const target = item.payload;
    if (
      !stores.settings.allConnections.some(
        ({ id }) => id === target.connectionId,
      )
    )
      return;
    const query = navigation.tabState.queryFor(item.id);
    if ('owner' in target) {
      void routes.forgeRepository.open(target, {
        mergeQuery: false,
        query: { ...query, view: 'files' },
      });
    } else {
      void routes.files.open(
        { projectId: String(target.projectId) },
        {
          mergeQuery: false,
          query: { ...query, ...accountQuery(target.connectionId) },
        },
      );
    }
  }

  close(item: FilesNavItem) {
    this.queues.requestClose(new Set([item.id]), () => this.dismiss(item));
  }

  private dismiss(item: FilesNavItem) {
    const { routes, navigation } = this.workspace;
    closeWorkspaceTab(this.workspace, item, this.activeItemId, () => {
      if (isForgeWorkspaceTab(item)) {
        navigation.forge.selectRepository(item.payload);
      } else {
        const { projectId, connectionId } = item.payload;
        void routes.repository.open(
          { projectId: String(projectId) },
          { mergeQuery: false, query: accountQuery(connectionId) },
        );
      }
    });
  }
}
