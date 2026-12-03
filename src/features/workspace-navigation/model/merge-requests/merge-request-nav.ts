import { compareShallow, observable, reaction } from 'mobx';
import type { GitLabProjectDC } from '@/shared/api/gitlab';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import type {
  NavTreeItem,
  NavTreeStore,
} from '@/shared/lib/navigation/nav-tree';
import {
  type RepositoryNavGroup,
  repositoryGroupId,
  upsertRepositoryGroup,
} from '../repository-nav-group';
import type { Workspace } from '../workspace';
import {
  closeWorkspaceTab,
  isMergeRequestNavItem,
  MERGE_REQUEST_NAV_KIND,
  type MergeRequestNavItem,
  type MergeRequestNavPayload,
  type MergeRequestStatus,
} from '../workspace-tab';
import { MergeRequestTabSession } from './merge-request-tab-session';

export const MERGE_REQUEST_TAB_LIFETIME = 2 * 60 * 60 * 1000;

export const pruneOrphanedMergeRequestItems = (
  navTree: Pick<NavTreeStore, 'items' | 'removeItem'>,
  connectionIds: readonly string[],
) => {
  const availableConnections = new Set(connectionIds);
  const orphanedItemIds = navTree.items.flatMap((item) => {
    if (item.kind !== MERGE_REQUEST_NAV_KIND) {
      return [];
    }

    const payload = item.payload as Partial<MergeRequestNavPayload> | null;
    return typeof payload?.connectionId !== 'string' ||
      !availableConnections.has(payload.connectionId)
      ? [item.id]
      : [];
  });

  for (const itemId of orphanedItemIds) {
    navTree.removeItem(itemId);
  }
};

export const createMergeRequestNavItemId = (
  payload: Pick<
    MergeRequestNavPayload,
    'connectionId' | 'projectId' | 'mergeRequestIid'
  >,
) =>
  `merge-request:${payload.connectionId}:${payload.projectId}:${payload.mergeRequestIid}`;

export class MergeRequestNavAdapter {
  private readonly reviewSessions = observable.map<
    string,
    MergeRequestTabSession
  >(undefined, { deep: false });

  isChatBusy(id: string) {
    return this.reviewSessions.get(id)?.chatBusy ?? false;
  }

  reviewSession(id: string | null) {
    if (!id) return new MergeRequestTabSession();
    let session = this.reviewSessions.get(id);
    if (!session) {
      session = new MergeRequestTabSession();
      this.reviewSessions.set(id, session);
    }
    return session;
  }

  rememberReviewPosition(id = this.activeItemId) {
    if (id) this.reviewSessions.get(id)?.scroll.rememberForSwitch();
  }

  constructor(private readonly globals: Workspace) {}

  start() {
    const stopRouteSync = reaction(
      () => ({
        connectionId: this.globals.stores.settings.activeId,
        isOpened: this.globals.routes.mergeRequest.isOpened,
        projectId: this.globals.routes.mergeRequest.params?.projectId,
        mergeRequestIid:
          this.globals.routes.mergeRequest.params?.mergeRequestIid,
      }),
      () => this.syncCurrentRoute(),
      { equals: compareShallow },
    );
    const stopConnectionSync = reaction(
      () =>
        this.globals.stores.settings.connections.map(
          (connection) => connection.id,
        ),
      (connectionIds) =>
        pruneOrphanedMergeRequestItems(
          this.globals.stores.navTree,
          connectionIds,
        ),
    );

    this.migrateLegacyTabs();
    this.pruneOrphanedItems();
    this.syncCurrentRoute();
    const navTree = this.globals.stores.navTree;
    for (const item of navTree.items) {
      if (
        isMergeRequestNavItem(item) &&
        !Number.isFinite(item.payload.lastOpenedAt)
      ) {
        this.touch(item);
      }
    }

    let expiryTimer: ReturnType<typeof setTimeout> | undefined;
    const scheduleExpiry = () => {
      clearTimeout(expiryTimer);
      const now = Date.now();
      const activeItemId = this.activeItemId;
      const expired = new Set<string>();
      let nextExpiry = Infinity;
      for (const item of navTree.items) {
        if (!isMergeRequestNavItem(item) || item.id === activeItemId) continue;
        const expiresAt =
          (item.payload.lastOpenedAt ?? now) + MERGE_REQUEST_TAB_LIFETIME;
        if (expiresAt <= now) expired.add(item.id);
        else nextExpiry = Math.min(nextExpiry, expiresAt);
      }
      if (Number.isFinite(nextExpiry)) {
        expiryTimer = setTimeout(
          scheduleExpiry,
          Math.min(nextExpiry - now, MERGE_REQUEST_TAB_LIFETIME),
        );
      }
      if (expired.size) navTree.removeItems(expired);
    };
    const stopSessions = reaction(
      () => navTree.items.map(({ id }) => id),
      (ids) => {
        const open = new Set(ids);
        for (const [id, session] of this.reviewSessions) {
          if (open.has(id)) continue;
          session.disposeChat();
          this.reviewSessions.delete(id);
        }
      },
    );
    const stopExpiry = reaction(
      () => [navTree.items, this.activeItemId],
      scheduleExpiry,
      { fireImmediately: true },
    );
    return () => {
      stopRouteSync();
      stopConnectionSync();
      stopExpiry();
      stopSessions();
      clearTimeout(expiryTimer);
      for (const session of this.reviewSessions.values()) session.disposeChat();
      this.reviewSessions.clear();
    };
  }

  get activeItemId(): string | null {
    if (!this.globals.routes.mergeRequest.isOpened) {
      return null;
    }

    const connectionId = this.globals.stores.settings.activeId;
    const projectId = Number(
      this.globals.routes.mergeRequest.params?.projectId,
    );
    const mergeRequestIid = Number(
      this.globals.routes.mergeRequest.params?.mergeRequestIid,
    );

    if (
      !connectionId ||
      !Number.isInteger(projectId) ||
      !Number.isInteger(mergeRequestIid)
    ) {
      return null;
    }

    return createMergeRequestNavItemId({
      connectionId,
      projectId,
      mergeRequestIid,
    });
  }

  open(
    connectionId: string,
    project: Pick<
      GitLabProjectDC,
      'id' | 'path_with_namespace' | 'namespace' | 'avatar_url'
    >,
    mergeRequestIid: number,
    title: string,
  ) {
    const target = { connectionId, projectId: project.id, mergeRequestIid };
    const existing = this.findItem(target);
    const payload: MergeRequestNavPayload = {
      ...existing?.payload,
      ...target,
      projectPath:
        project.path_with_namespace || existing?.payload.projectPath || '',
      lastOpenedAt: Date.now(),
    };

    this.upsertItem(
      payload,
      title,
      project.namespace?.kind,
      project.avatar_url,
    );
    this.navigate(payload);
  }

  updateDetails(
    connectionId: string,
    projectId: number,
    mergeRequestIid: number,
    details: {
      title: string;
      projectPath?: string;
      projectAvatarUrl?: string | null;
      namespaceKind?: NonNullable<GitLabProjectDC['namespace']>['kind'];
      status?: MergeRequestStatus;
    },
  ) {
    const target = { connectionId, projectId, mergeRequestIid };
    const existing = this.findItem(target);
    this.upsertItem(
      {
        ...existing?.payload,
        ...target,
        projectPath: details.projectPath || existing?.payload.projectPath || '',
        status: details.status ?? existing?.payload.status,
        lastOpenedAt: existing?.payload.lastOpenedAt ?? Date.now(),
      },
      details.title || existing?.title || '',
      details.namespaceKind,
      details.projectAvatarUrl,
    );
  }

  select(item: NavTreeItem) {
    if (!isMergeRequestNavItem(item)) return;
    this.touch(item);
    if (item.id !== this.activeItemId) this.navigate(item.payload, item.id);
  }

  selectGroup(group: RepositoryNavGroup) {
    const { connectionId, projectId } = group.payload ?? {};
    if (
      typeof connectionId !== 'string' ||
      !Number.isInteger(projectId) ||
      !this.globals.stores.settings.connections.some(
        (connection) => connection.id === connectionId,
      )
    ) {
      return;
    }

    this.rememberReviewPosition();
    void this.globals.routes.repository.open(
      { projectId: String(projectId) },
      { mergeQuery: false, query: accountQuery(connectionId) },
    );
  }

  selectNamespace(connectionId: string, groupPath: string) {
    const { settings } = this.globals.stores;
    if (!settings.connections.some(({ id }) => id === connectionId)) return;
    this.rememberReviewPosition();
    void this.globals.routes.group.open(
      { groupPath },
      { mergeQuery: false, query: accountQuery(connectionId) },
    );
  }

  close(item: NavTreeItem) {
    if (!isMergeRequestNavItem(item)) return;
    closeWorkspaceTab(this.globals, item, this.activeItemId, () => {
      const { connectionId, projectId } = item.payload;
      const { settings } = this.globals.stores;
      if (!settings.connections.some(({ id }) => id === connectionId)) return;
      void this.globals.routes.mergeRequests.open(
        { projectId: String(projectId) },
        { mergeQuery: false, query: accountQuery(connectionId) },
      );
    });
  }

  private syncCurrentRoute() {
    const connectionId = this.globals.stores.settings.activeId;
    const projectId = Number(
      this.globals.routes.mergeRequest.params?.projectId,
    );
    const mergeRequestIid = Number(
      this.globals.routes.mergeRequest.params?.mergeRequestIid,
    );

    if (
      !this.globals.routes.mergeRequest.isOpened ||
      !connectionId ||
      !Number.isInteger(projectId) ||
      !Number.isInteger(mergeRequestIid)
    ) {
      return;
    }

    const navTree = this.globals.stores.navTree;
    const tab = { connectionId, projectId, mergeRequestIid };
    const item = this.findItem(tab);
    if (item) {
      this.touch(item);
      return;
    }

    const groupId = repositoryGroupId(connectionId, projectId);
    const projectPath = navTree.groups.find(
      (group) => group.id === groupId,
    )?.title;
    this.upsertItem(
      {
        ...tab,
        projectPath: projectPath ?? '',
        lastOpenedAt: Date.now(),
      },
      '',
    );
  }

  private pruneOrphanedItems() {
    pruneOrphanedMergeRequestItems(
      this.globals.stores.navTree,
      this.globals.stores.settings.connections.map(
        (connection) => connection.id,
      ),
    );
  }

  private findItem(
    target: Pick<
      MergeRequestNavPayload,
      'connectionId' | 'projectId' | 'mergeRequestIid'
    >,
  ) {
    const id = createMergeRequestNavItemId(target);
    return this.globals.stores.navTree.items.find(
      (item): item is MergeRequestNavItem =>
        item.id === id && isMergeRequestNavItem(item),
    );
  }

  private touch(item: MergeRequestNavItem) {
    const lastOpenedAt = Date.now();
    if (item.payload.lastOpenedAt !== lastOpenedAt) {
      this.globals.stores.navTree.upsertItem({
        ...item,
        payload: { ...item.payload, lastOpenedAt },
      });
    }
  }

  private upsertItem(
    payload: MergeRequestNavPayload,
    title: string,
    namespaceKind?: NonNullable<GitLabProjectDC['namespace']>['kind'],
    avatarUrl?: string | null,
  ) {
    const groupId = upsertRepositoryGroup(
      this.globals.stores.navTree,
      payload.connectionId,
      payload.projectId,
      payload.projectPath,
      namespaceKind,
      avatarUrl,
    );
    this.globals.stores.navTree.upsertItem<
      typeof MERGE_REQUEST_NAV_KIND,
      MergeRequestNavPayload
    >({
      id: createMergeRequestNavItemId(payload),
      groupId,
      kind: MERGE_REQUEST_NAV_KIND,
      title,
      payload,
    });
  }

  private navigate(payload: MergeRequestNavPayload, restoreId?: string) {
    if (this.activeItemId !== createMergeRequestNavItemId(payload)) {
      this.rememberReviewPosition();
    }
    const connectionExists = this.globals.stores.settings.connections.some(
      (connection) => connection.id === payload.connectionId,
    );
    if (!connectionExists) {
      this.globals.stores.navTree.removeItem(
        createMergeRequestNavItemId(payload),
      );
      return;
    }

    void this.globals.routes.mergeRequest.open(
      {
        projectId: String(payload.projectId),
        mergeRequestIid: String(payload.mergeRequestIid),
      },
      {
        mergeQuery: false,
        query: {
          ...(restoreId
            ? this.globals.navigation.tabState.queryFor(restoreId)
            : {}),
          ...accountQuery(payload.connectionId),
        },
      },
    );
  }

  private migrateLegacyTabs() {
    const legacyStorageKey = 'githome:open-merge-request-tabs';
    try {
      const raw = localStorage.getItem(legacyStorageKey);
      if (!raw) {
        return;
      }

      const legacyTabs = JSON.parse(raw) as Array<{
        connectionId: string;
        projectId: number;
        projectPath: string;
        mergeRequestIid: number;
        title: string;
      }>;

      for (const tab of legacyTabs) {
        if (
          !tab.connectionId ||
          !Number.isInteger(tab.projectId) ||
          !Number.isInteger(tab.mergeRequestIid)
        ) {
          continue;
        }

        const payload: MergeRequestNavPayload = {
          connectionId: tab.connectionId,
          projectId: tab.projectId,
          projectPath: tab.projectPath || '',
          mergeRequestIid: tab.mergeRequestIid,
        };
        const itemId = createMergeRequestNavItemId(payload);
        if (
          this.globals.stores.navTree.items.some((item) => item.id === itemId)
        ) {
          continue;
        }

        this.upsertItem(payload, tab.title);
      }

      localStorage.removeItem(legacyStorageKey);
    } catch {
      // Ignore invalid legacy storage and leave it untouched for inspection.
    }
  }
}
