import { action, compareShallow, observable, reaction } from '@xmob/core';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import {
  repositoryGroupId,
  upsertRepositoryGroup,
} from '../repository-nav-group';
import type { Workspace } from '../workspace';
import {
  closeWorkspaceTab,
  ISSUE_NAV_KIND,
  type IssueNavItem,
  type IssueTabTarget,
  isIssueNavItem,
} from '../workspace-tab';

export const issueTabId = ({
  connectionId,
  projectId,
  issueIid,
}: IssueTabTarget) => `issue:${connectionId}:${projectId}:${issueIid}`;

export class IssueNavAdapter {
  private readonly discussions = new Map<
    string,
    { body: string; thread: boolean; showSystem: boolean }
  >();

  discussionFor(target: IssueTabTarget) {
    const id = issueTabId(target);
    let state = this.discussions.get(id);
    if (!state) {
      state = observable({ body: '', thread: false, showSystem: true });
      this.discussions.set(id, state);
    }
    return state;
  }

  constructor(private readonly workspace: Workspace) {}

  private get target(): IssueTabTarget | null {
    const { issue } = this.workspace.routes;
    const connectionId = this.workspace.stores.settings.activeConnection?.id;
    const projectId = Number(issue.params?.projectId);
    const issueIid = Number(issue.params?.issueIid);
    return issue.isOpened &&
      connectionId &&
      Number.isSafeInteger(projectId) &&
      projectId > 0 &&
      Number.isSafeInteger(issueIid) &&
      issueIid > 0
      ? { connectionId, projectId, issueIid }
      : null;
  }

  get activeItemId() {
    const target = this.target;
    return target && issueTabId(target);
  }

  start() {
    const { navTree, repository, settings } = this.workspace.stores;
    const stopConnections = reaction(
      () => settings.connections.map(({ id }) => id),
      (ids) => {
        const orphaned = navTree.items
          .filter(isIssueNavItem)
          .filter(({ payload }) => !ids.includes(payload.connectionId));
        if (orphaned.length)
          navTree.removeItems(new Set(orphaned.map(({ id }) => id)));
      },
      { fireImmediately: true, equals: compareShallow },
    );
    const stopRoute = reaction(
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
        const { project, ...target } = state;
        this.upsert(target, undefined, project?.path_with_namespace);
      },
      { fireImmediately: true, equals: compareShallow },
    );
    const stopDiscussions = reaction(
      () => navTree.items,
      (items) => {
        const open = new Set(items.map(({ id }) => id));
        for (const id of this.discussions.keys())
          if (!open.has(id)) this.discussions.delete(id);
      },
    );
    return () => {
      stopDiscussions();
      stopRoute();
      stopConnections();
    };
  }

  updateTitle(target: IssueTabTarget, title: string) {
    if (this.activeItemId === issueTabId(target)) this.upsert(target, title);
  }

  private upsert(target: IssueTabTarget, title?: string, path?: string) {
    const { navTree, repository, settings } = this.workspace.stores;
    const id = issueTabId(target);
    const project =
      settings.activeId === target.connectionId &&
      repository.project?.id === target.projectId
        ? repository.project
        : null;
    const existingGroup = navTree.groups.find(
      ({ id }) =>
        id === repositoryGroupId(target.connectionId, target.projectId),
    );
    const groupId = upsertRepositoryGroup(
      navTree,
      target.connectionId,
      target.projectId,
      path ??
        project?.path_with_namespace ??
        existingGroup?.title ??
        `#${target.projectId}`,
      project?.namespace?.kind,
      project?.avatar_url,
    );
    const existing = navTree.items.find((item) => item.id === id);
    if (existing && (title === undefined || title === existing.title)) return;
    const item: IssueNavItem = {
      id,
      groupId,
      kind: ISSUE_NAV_KIND,
      title: title ?? '',
      payload: target,
    };
    navTree.upsertItem(item);
  }

  open(
    projectId: number,
    issueIid: number,
    title?: string,
    connectionId = this.workspace.stores.settings.activeId,
  ) {
    if (!connectionId) return;
    this.workspace.navigation.mergeRequests.rememberReviewPosition();
    this.upsert({ connectionId, projectId, issueIid }, title);
    this.navigate({ connectionId, projectId, issueIid });
  }

  private navigate(
    { connectionId, projectId, issueIid }: IssueTabTarget,
    restoreId?: string,
  ) {
    void this.workspace.routes.issue.open(
      { projectId: String(projectId), issueIid: String(issueIid) },
      {
        mergeQuery: false,
        query: {
          ...(restoreId
            ? this.workspace.navigation.tabState.queryFor(restoreId)
            : {}),
          ...accountQuery(connectionId),
        },
      },
    );
  }

  @action
  select(item: IssueNavItem) {
    if (item.id === this.activeItemId) return;
    const { connectionId, projectId, issueIid } = item.payload;
    const { settings } = this.workspace.stores;
    if (!settings.connections.some(({ id }) => id === connectionId)) return;
    this.workspace.navigation.mergeRequests.rememberReviewPosition();
    this.navigate({ connectionId, projectId, issueIid }, item.id);
  }

  close(item: IssueNavItem) {
    closeWorkspaceTab(this.workspace, item, this.activeItemId, () =>
      this.openList(item.payload.projectId),
    );
  }

  openList(projectId: number) {
    void this.workspace.routes.issues.open(
      { projectId: String(projectId) },
      { mergeQuery: false },
    );
  }

  forget(projectId: number, issueIid: number) {
    const { settings, navTree } = this.workspace.stores;
    if (settings.activeId)
      navTree.removeItem(
        issueTabId({ connectionId: settings.activeId, projectId, issueIid }),
      );
  }

  remove(projectId: number, issueIid: number) {
    this.forget(projectId, issueIid);
    this.openList(projectId);
  }
}
