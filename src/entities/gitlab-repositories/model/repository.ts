import {
  action,
  actionBound,
  computed,
  observableRef,
  runInAction,
} from '@xmob/core';
import type { GitLabProjectDC } from '@/shared/api/gitlab/data-contracts';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import { PROJECT_CACHE_TTL } from '@/shared/api/gitlab/queries/projects/cache';
import type { SettingsStore } from '@/shared/lib/gitlab/connection/settings';
import { appStorage } from '@/shared/lib/storage';
import {
  type ProjectVisit,
  rankedProjectIds,
  recordProjectVisit,
} from './project-usage';

export class Repository {
  private static readonly projectUsageKey = appStorage.key<ProjectVisit[]>(
    'project-usage',
    [],
  );

  @observableRef private accessor preview: {
    account: string;
    project: GitLabProjectDC;
  } | null = null;
  @observableRef private accessor readProject:
    | (() => GitLabProjectDC | undefined)
    | null = null;
  private previewTimer?: ReturnType<typeof setTimeout>;

  constructor(private settings: SettingsStore) {}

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

  @computed
  get project(): GitLabProjectDC | null {
    const account = this.usageAccount;
    if (!account) return null;
    return (
      this.readProject?.() ??
      (this.preview?.account === account ? this.preview.project : null)
    );
  }

  @action
  setProject(project: GitLabProjectDC) {
    const account = this.usageAccount;
    if (!account) return;
    this.preview = { account, project };
    clearTimeout(this.previewTimer);
    this.previewTimer = setTimeout(this.clearPreview, PROJECT_CACHE_TTL);
  }

  @action
  bindProject(read: () => GitLabProjectDC | undefined, signal: AbortSignal) {
    if (signal.aborted) return;
    this.readProject = read;
    signal.addEventListener(
      'abort',
      () =>
        runInAction(() => {
          if (this.readProject === read) this.readProject = null;
        }),
      { once: true },
    );
  }

  @actionBound
  private clearPreview() {
    this.preview = null;
  }
}
