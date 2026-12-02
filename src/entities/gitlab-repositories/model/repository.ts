import { action, computed } from 'mobx';
import type { GitLabProjectDC } from '@/shared/api/gitlab';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import type { SettingsStore } from '@/shared/lib/gitlab/connection/settings';
import { appStorage } from '@/shared/lib/storage';
import {
  type ProjectVisit,
  rankedProjectIds,
  recordProjectVisit,
} from './project-usage';

type ProjectsByConnection = Record<string, GitLabProjectDC>;

export class Repository {
  private static readonly projectsByConnectionKey =
    appStorage.key<ProjectsByConnection>('selected-projects', {});
  private static readonly projectUsageKey = appStorage.key<ProjectVisit[]>(
    'project-usage',
    [],
  );

  constructor(private settings: SettingsStore) {}

  private get connectionId(): string | null {
    return this.settings.activeId;
  }

  @computed
  get usageAccount() {
    const connection = this.settings.activeConnection;
    return connection ? JSON.stringify(gitlabConnectionKey(connection)) : null;
  }

  @computed
  get frequentlyUsedProjectIds() {
    const account = this.usageAccount;
    return account
      ? rankedProjectIds(Repository.projectUsageKey.value, account)
      : [];
  }

  @action
  recordVisit(account: string, projectId: number) {
    Repository.projectUsageKey.value = recordProjectVisit(
      Repository.projectUsageKey.value,
      account,
      projectId,
    );
  }

  /** Cached GitLab project info for the active connection. */
  @computed
  get project(): GitLabProjectDC | null {
    const connectionId = this.connectionId;
    if (!connectionId) {
      return null;
    }

    return Repository.projectsByConnectionKey.value[connectionId] ?? null;
  }

  @action
  setProject(project: GitLabProjectDC, connectionId = this.connectionId) {
    if (!connectionId) {
      return;
    }

    Repository.projectsByConnectionKey.value = {
      ...Repository.projectsByConnectionKey.value,
      [connectionId]: project,
    };
  }

  @action
  clear() {
    const connectionId = this.connectionId;
    if (!connectionId) {
      return;
    }

    const projects = { ...Repository.projectsByConnectionKey.value };
    delete projects[connectionId];
    Repository.projectsByConnectionKey.value = projects;
  }
}
