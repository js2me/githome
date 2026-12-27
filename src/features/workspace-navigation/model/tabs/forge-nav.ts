import { action, compareShallow, reaction } from '@xmob/core';
import type { ForgeConnection } from '@/shared/api/forge/connection';
import { parseGithubResource } from '@/shared/api/github/workspace/navigation/inbox';
import type { ReviewTabSession } from '../review-tab-session';
import type { Workspace } from '../workspace';
import {
  closeWorkspaceTab,
  FORGE_PULL_REQUEST_NAV_KIND,
  type ForgePullRequestNavItem,
  type ForgePullRequestTarget,
  type ForgeRepositoryTabTarget,
  isForgePullRequestNavItem,
} from '../workspace-tab';

const tabId = ({ connectionId, owner, repo, number }: ForgePullRequestTarget) =>
  JSON.stringify([
    FORGE_PULL_REQUEST_NAV_KIND,
    connectionId,
    owner.toLowerCase(),
    repo.toLowerCase(),
    number,
  ]);

export class ForgeNavAdapter {
  private readonly reviews = new Map<string, ReviewTabSession>();

  constructor(private readonly workspace: Workspace) {}

  get target(): ForgePullRequestTarget | null {
    const { routes, stores } = this.workspace;
    const params =
      routes.forgePullRequest.isOpened && routes.forgePullRequest.params;
    if (
      !params ||
      stores.settings.activeSession?.id !== params.connectionId ||
      stores.settings.activeConnection
    )
      return null;
    const number = Number(params.number);
    return /^[1-9]\d*$/.test(params.number) && Number.isSafeInteger(number)
      ? { ...params, number }
      : null;
  }

  get activeItemId() {
    const target = this.target;
    return target && tabId(target);
  }

  start() {
    const { navTree, settings } = this.workspace.stores;
    reaction(
      () =>
        settings.allConnections.filter(
          ({ gitlabUrl }) => gitlabUrl === undefined,
        ),
      (accounts) => {
        const available = new Set(accounts.map(({ id }) => id));
        const orphaned = new Set(
          navTree.items
            .filter(isForgePullRequestNavItem)
            .filter(({ payload }) => !available.has(payload.connectionId))
            .map(({ id }) => id),
        );
        if (orphaned.size) navTree.removeItems(orphaned);
        for (const account of accounts) this.migrateGithubTabs(account);
      },
      { fireImmediately: true, equals: compareShallow },
    );
    reaction(
      () => this.target,
      (target) => {
        if (target) this.upsert(target, undefined, Date.now());
      },
      { fireImmediately: true, equals: compareShallow },
    );
    reaction(
      () => navTree.items,
      (items) => {
        const open = new Set(items.map(({ id }) => id));
        for (const id of this.reviews.keys())
          if (!open.has(id)) this.reviews.delete(id);
      },
    );
  }

  reviewFor<T extends ReviewTabSession>(
    target: ForgePullRequestTarget,
    create: (id: string) => T,
  ): T {
    const id = tabId(target);
    const review = this.reviews.get(id);
    if (review) return review as T;
    const next = create(id);
    this.reviews.set(id, next);
    return next;
  }

  rememberReviewPosition(id: string) {
    this.reviews.get(id)?.scroll.rememberForSwitch();
  }

  @action
  upsert(
    target: ForgePullRequestTarget,
    title?: string,
    lastOpenedAt?: number,
  ) {
    const { navTree } = this.workspace.stores;
    const id = tabId(target);
    const existing = navTree.items.find(
      (item): item is ForgePullRequestNavItem =>
        item.id === id && isForgePullRequestNavItem(item),
    );
    if (
      existing &&
      lastOpenedAt === undefined &&
      (title === undefined || title === existing.title)
    )
      return;
    navTree.upsertItem<
      ForgePullRequestNavItem['kind'],
      ForgePullRequestNavItem['payload']
    >({
      id,
      groupId: '',
      kind: FORGE_PULL_REQUEST_NAV_KIND,
      title: title ?? existing?.title ?? '',
      payload: {
        ...target,
        lastOpenedAt: lastOpenedAt ?? existing?.payload.lastOpenedAt,
      },
    });
  }

  select(item: ForgePullRequestNavItem) {
    if (item.id === this.activeItemId) return;
    const { connectionId, owner, repo, number } = item.payload;
    if (
      !this.workspace.stores.settings.allConnections.some(
        ({ id, gitlabUrl }) => id === connectionId && gitlabUrl === undefined,
      )
    )
      return;
    void this.workspace.routes.forgePullRequest.open(
      { connectionId, owner, repo, number: String(number) },
      {
        mergeQuery: false,
        query: this.workspace.navigation.tabState.queryFor(item.id),
      },
    );
  }

  selectRepository({ connectionId, owner, repo }: ForgeRepositoryTabTarget) {
    void this.workspace.routes.forgeRepository.open(
      { connectionId, owner, repo },
      { mergeQuery: false },
    );
  }

  close(item: ForgePullRequestNavItem) {
    closeWorkspaceTab(this.workspace, item, this.activeItemId, () =>
      this.selectRepository(item.payload),
    );
  }

  private migrateGithubTabs(account: ForgeConnection) {
    if (account.provider !== 'github') return;
    const key = `githome:github-workspace:${account.id}:${account.credentialsRevision ?? 'original'}`;
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return;
      const tabs = JSON.parse(raw) as Array<{
        repository?: string;
        number?: number;
        title?: string;
      }>;
      if (!Array.isArray(tabs)) return;
      for (const tab of tabs) {
        if (
          typeof tab?.repository !== 'string' ||
          typeof tab.title !== 'string'
        )
          continue;
        const resource = parseGithubResource(`${tab.repository}#${tab.number}`);
        if (!resource?.number) continue;
        const [owner, repo] = resource.repository.split('/');
        if (owner && repo)
          this.upsert(
            { connectionId: account.id, owner, repo, number: resource.number },
            tab.title,
          );
      }
      localStorage.removeItem(key);
    } catch {
      // Navigation remains available without legacy storage.
    }
  }
}
