import {
  actionBound,
  computed,
  computedStruct,
  observable,
  observableRef,
  runInAction,
} from 'mobx';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { SettingsStore } from '@/shared/lib/gitlab/connection/settings';
import { t } from '@/shared/lib/i18n';
import type { NotificationState } from '@/shared/lib/notifications/contracts';
import type { NotificationPlatform } from '@/shared/lib/notifications/platform';
import { appStorage } from '@/shared/lib/storage';
import {
  type CiRule,
  jobEvents,
  mergeEvents,
  pipelineEvents,
  reviewEvents,
  type Subscription,
  sameProject,
  sources,
} from './subscription';

export interface Watch {
  subscription: Subscription;
  connection: GitLabConnection;
}

export interface Preferences {
  enabled: boolean;
  projects: Subscription[];
}

const preferenceKey = appStorage.key<Preferences>('notifications', {
  enabled: false,
  projects: [],
});

function validRule(rule: CiRule) {
  return (
    rule &&
    typeof rule.id === 'string' &&
    rule.id.length > 0 &&
    sources.includes(rule.source) &&
    typeof rule.ref === 'string' &&
    (!(rule.source === 'branch' || rule.source === 'tag') ||
      !!rule.ref.trim()) &&
    typeof rule.job === 'string' &&
    Array.isArray(rule.events) &&
    rule.events.length > 0 &&
    rule.events.every((event) =>
      (rule.job ? jobEvents : pipelineEvents).some((id) => id === event),
    )
  );
}

function validProject(item: Subscription) {
  return (
    item &&
    Number.isSafeInteger(item.projectId) &&
    item.projectId > 0 &&
    typeof item.path === 'string' &&
    ['all', 'mine', 'reviewer'].includes(item.scope) &&
    Array.isArray(item.events) &&
    item.events.every((event) =>
      [...mergeEvents, ...reviewEvents].includes(event),
    ) &&
    Array.isArray(item.rules) &&
    item.rules.every(validRule) &&
    (item.events.length > 0 || item.rules.length > 0)
  );
}

export class NotificationStore {
  @observableRef accessor state: NotificationState | undefined;
  @observable accessor busy = false;
  @observable accessor error = false;
  @observable accessor syncError = false;
  @observable accessor syncing = false;
  readonly failures = observable.set<string>();
  private requestId = 0;

  constructor(
    private readonly settings: Pick<SettingsStore, 'connections'>,
    readonly platform: NotificationPlatform | undefined,
    private readonly preference: { value: Preferences } = preferenceKey,
  ) {}

  @computed get enabled() {
    return this.preference.value?.enabled === true;
  }
  @computed get allowed() {
    return (
      this.state?.permission === 'granted' ||
      this.state?.permission === 'available'
    );
  }
  @computedStruct get projects() {
    const stored = this.preference.value?.projects;
    return Array.isArray(stored)
      ? stored.filter(
          (item) =>
            validProject(item) &&
            this.settings.connections.some((connection) =>
              sameProject(item, connection, item.projectId),
            ),
        )
      : [];
  }

  @computedStruct get watches(): Watch[] {
    if (!this.enabled || !this.allowed) return [];
    const targets: Watch[] = [];
    for (const item of this.projects) {
      const connection = this.settings.connections.find((account) =>
        sameProject(item, account, item.projectId),
      );
      if (!connection?.gitToken.trim() || !connection.gitlabUrl.trim())
        continue;
      // A restricted CI endpoint must not prevent delivery of MR events (or vice versa).
      if (item.events.length)
        targets.push({ connection, subscription: { ...item, rules: [] } });
      if (item.rules.length)
        targets.push({
          connection,
          subscription: { ...item, scope: 'all', events: [] },
        });
    }
    return targets;
  }

  @actionBound prune() {
    const projects = this.projects;
    if (this.preference.value?.projects?.length !== projects.length)
      this.preference.value = { enabled: this.enabled, projects };
  }

  @actionBound save(item: Subscription) {
    const connection = this.settings.connections.find((account) =>
      sameProject(item, account, item.projectId),
    );
    if (!connection) return;
    const projects = this.projects.slice();
    const index = projects.findIndex((other) =>
      sameProject(other, connection, item.projectId),
    );
    if (validProject(item)) {
      if (index === -1) projects.push(item);
      else projects[index] = item;
    } else if (index !== -1) projects.splice(index, 1);
    else return;
    this.preference.value = { enabled: this.enabled, projects };
  }

  @actionBound async refresh() {
    if (!this.platform || this.busy) return;
    const current = ++this.requestId;
    try {
      const state = await this.platform.api.getState();
      if (current === this.requestId)
        runInAction(() => {
          this.state = state;
          this.error = false;
        });
    } catch {
      if (current === this.requestId)
        runInAction(() => {
          this.error = true;
        });
    }
  }

  @actionBound async setEnabled(enabled: boolean) {
    if (!enabled) {
      this.requestId++;
      this.preference.value = { enabled: false, projects: this.projects };
      this.busy = false;
      this.error = false;
      return;
    }
    if (!this.platform || this.busy) return;
    await this.request(
      (platform) =>
        platform.kind === 'android'
          ? platform.api.allow()
          : platform.api.getState(),
      true,
    );
  }

  @actionBound async test() {
    if (!this.enabled || !this.allowed) return;
    await this.request(async ({ api }) => {
      await api.show({ title: 'GitHome', body: t('notifications.sample') });
      return api.getState();
    });
  }

  @actionBound async fast(enabled: boolean) {
    if (
      enabled &&
      (this.state?.fastBlocked ||
        !this.watches.length ||
        this.syncing ||
        this.syncError)
    )
      return;
    await this.request(async (platform) =>
      platform.kind === 'android'
        ? platform.api.setFast({ enabled })
        : platform.api.getState(),
    );
  }

  @actionBound async settingsPage() {
    if (this.platform?.kind !== 'android') return;
    try {
      await this.platform.api.settings();
    } catch {
      runInAction(() => {
        this.error = true;
      });
    }
  }

  private async request(
    load: (platform: NotificationPlatform) => Promise<NotificationState>,
    enable = false,
  ) {
    if (!this.platform || this.busy) return;
    const current = ++this.requestId;
    this.busy = true;
    this.error = false;
    try {
      const state = await load(this.platform);
      if (current !== this.requestId) return;
      runInAction(() => {
        this.state = state;
        if (enable && this.allowed)
          this.preference.value = { enabled: true, projects: this.projects };
      });
    } catch {
      if (current === this.requestId)
        runInAction(() => {
          this.error = true;
        });
    } finally {
      if (current === this.requestId)
        runInAction(() => {
          this.busy = false;
        });
    }
  }
}
