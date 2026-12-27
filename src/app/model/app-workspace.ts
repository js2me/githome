import { compareShallow, reaction } from '@xmob/core';
import { AutoCloseStore } from '@/entities/gitlab-merge-requests/model/auto-close/store';
import { Repository } from '@/entities/gitlab-repositories/model/repository';
import { NotificationStore } from '@/entities/notifications/model/store';
import { IssueNavAdapter } from '@/features/workspace-navigation/model/issues/issue-nav';
import { MergeRequestNavAdapter } from '@/features/workspace-navigation/model/merge-requests/merge-request-nav';
import { PipelinesNavAdapter } from '@/features/workspace-navigation/model/pipelines/pipelines-nav';
import { FilesNavAdapter } from '@/features/workspace-navigation/model/tabs/files-nav';
import { ForgeNavAdapter } from '@/features/workspace-navigation/model/tabs/forge-nav';
import { WorkspaceTabState } from '@/features/workspace-navigation/model/tabs/tab-state';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import { SettingsStore } from '@/shared/lib/gitlab/connection/settings';
import {
  ACCOUNT_QUERY,
  accountLocation,
  isGitLabPath,
} from '@/shared/lib/navigation/account-location';
import { NavTreeStore } from '@/shared/lib/navigation/nav-tree';
import { Router } from '@/shared/lib/navigation/router';
import { notificationPlatform } from '@/shared/lib/notifications/platform';
import { ThemeManager } from '@/shared/lib/theme/theme-manager';
import { HistoryGestureFeedback } from './history-gesture-feedback';
import { VMStore } from './vm-store';
import { resumeWorkspaceTab } from './workspace-resume';

export class AppWorkspace extends Router implements Workspace {
  readonly stores: {
    settings: SettingsStore;
    navTree: NavTreeStore;
    repository: Repository;
    autoClose: AutoCloseStore;
    notifications: NotificationStore;
    viewModels: VMStore;
    theme: ThemeManager;
  };
  readonly navigation: Workspace['navigation'];
  readonly historyGesture = new HistoryGestureFeedback();

  constructor(readonly offline: Workspace['offline']) {
    let settings: SettingsStore | undefined;
    super({ gitlabConnectionId: () => settings?.activeId ?? null });
    settings = new SettingsStore(() => accountLocation(this.history.location));
    const { pathname, search, hash, state } = this.history.location;
    if (
      isGitLabPath(pathname) &&
      !accountLocation(this.history.location) &&
      settings.activeId
    ) {
      const query = new URLSearchParams(search);
      query.set(ACCOUNT_QUERY, settings.activeId);
      this.history.replace({ pathname, search: query.toString(), hash }, state);
    }
    this.stores = {
      settings,
      navTree: new NavTreeStore(),
      repository: new Repository(settings),
      autoClose: new AutoCloseStore(settings),
      notifications: new NotificationStore(settings, notificationPlatform()),
      viewModels: new VMStore(this),
      theme: new ThemeManager(),
    };

    this.navigation = {
      forge: new ForgeNavAdapter(this),
      files: new FilesNavAdapter(this),
      tabState: new WorkspaceTabState(this),
      issues: new IssueNavAdapter(this),
      mergeRequests: new MergeRequestNavAdapter(this),
      pipelines: new PipelinesNavAdapter(this),
    };
    this.navigation.issues.start();
    this.navigation.mergeRequests.start();
    this.navigation.pipelines.start();
    this.navigation.forge.start();
    this.navigation.files.start();
    this.navigation.tabState.start();
    resumeWorkspaceTab(this);

    const repository = this.stores.repository;
    reaction(
      () => {
        const route = this.routes.repository;
        const projectId = Number(route.params?.projectId);
        const account = repository.usageAccount;
        return route.isOpened &&
          account &&
          Number.isSafeInteger(projectId) &&
          projectId > 0
          ? ([account, projectId] as const)
          : null;
      },
      (visit) => {
        if (visit) repository.recordVisit(...visit);
      },
      { fireImmediately: true, equals: compareShallow },
    );
  }
}
