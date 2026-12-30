import { action, actionBound, computed, observable } from '@xmob/core';
import type { ViewModelParams } from 'mobx-view-model';
import { createRef } from 'yummies/mobx';
import { connectPageLinks } from '@/features/workspace-navigation/model/tabs/page-tab';
import {
  type Workspace,
  WorkspaceVM,
} from '@/features/workspace-navigation/model/workspace';
import {
  type CloudCredentials,
  type ForgeConnection,
  parseCloudCredentials,
} from '@/shared/api/forge/connection';
import type { ForgeProvider } from '@/shared/api/forge/contracts';
import type { GitLabProjectDC } from '@/shared/api/gitlab';
import { createProjectOpenMergeRequestsPreviewQuery } from '@/shared/api/gitlab/queries/merge-requests/list';
import {
  normalizeJiraBaseUrl,
  parseConnectionDraft,
} from '@/shared/lib/gitlab/connection/connection';
import { t } from '@/shared/lib/i18n';
import {
  BookOpen,
  ChartLine,
  CircleExclamation,
  Code,
  CodePullRequest,
  Gear,
  Layers,
  Persons,
  Tag,
  Timeline,
} from '@/shared/lib/solid/icons';
import { AppSettings, type SettingsSection } from './app-settings';
import { RefreshShortcut } from './refresh-shortcut';
import { TabCommitUpdates } from './workspace/tab-commit-updates';

export class LayoutVM extends WorkspaceVM {
  readonly appSettings: AppSettings;
  readonly refreshShortcut = new RefreshShortcut();
  readonly tabCommitUpdates = new TabCommitUpdates();
  readonly connectionUrlInput = createRef<HTMLInputElement>();
  private readonly openMergeRequestsPreview =
    createProjectOpenMergeRequestsPreviewQuery({
      globals: this.globals,
      abortSignal: this.unmountSignal,
      params: () => {
        const { projectId } = this;
        return projectId === null || this.isMergeRequestDetailOpen
          ? false
          : { projectId };
      },
    });

  @observable accessor draftConnectionId: string | null = null;
  @observable accessor draftGitlabUrl = '';
  @observable accessor draftGitToken = '';
  @observable accessor draftJiraUrl = '';
  @observable accessor draftProvider: ForgeProvider = 'gitlab';
  @observable accessor draftBitbucketEmail = '';
  @observable accessor draftBitbucketWorkspace = '';

  @computed
  get cloudSession() {
    const session = this.globals.stores.settings.activeSession;
    return session?.gitlabConnection ? null : session;
  }

  @computed
  get cloudDraft(): CloudCredentials | null {
    switch (this.draftProvider) {
      case 'github':
        return { provider: 'github', gitToken: this.draftGitToken };
      case 'bitbucket':
        return {
          provider: 'bitbucket',
          gitToken: this.draftGitToken,
          email: this.draftBitbucketEmail,
          workspace: this.draftBitbucketWorkspace,
        };
      default:
        return null;
    }
  }

  constructor(globals: Workspace, params: ViewModelParams) {
    super(globals, params);

    this.appSettings = new AppSettings(globals);
  }

  willMount() {
    connectPageLinks(this.globals, this.unmountSignal);
    void this.appSettings.updates.connect(this.unmountSignal);
    this.appSettings.connectSystemLinks(this.unmountSignal);
    this.refreshShortcut.connect(window, this.unmountSignal);
    this.tabCommitUpdates.connect(this.globals, this.unmountSignal);
  }

  @computed
  get canSubmitConnection() {
    if (this.cloudDraft) return Boolean(parseCloudCredentials(this.cloudDraft));
    return Boolean(
      parseConnectionDraft(
        this.draftGitlabUrl,
        this.draftGitToken,
        this.draftJiraUrl,
      ),
    );
  }

  @computed
  get isDraftJiraUrlInvalid() {
    return Boolean(
      this.draftJiraUrl.trim() && !normalizeJiraBaseUrl(this.draftJiraUrl),
    );
  }

  @computed
  get projectId(): number | null {
    const {
      analytics,
      projectSettings,
      files,
      issue,
      issues,
      mergeRequest,
      mergeRequests,
      pipelines,
      repository,
      versions,
    } = this.globals.routes;

    const projectId =
      issue.params?.projectId ??
      issues.params?.projectId ??
      mergeRequest.params?.projectId ??
      mergeRequests.params?.projectId ??
      projectSettings.params?.projectId ??
      analytics.params?.projectId ??
      pipelines.params?.projectId ??
      files.params?.projectId ??
      versions.params?.projectId ??
      repository.params?.projectId;

    if (!projectId) {
      return null;
    }

    const id = Number(projectId);
    return Number.isNaN(id) ? null : id;
  }

  @computed
  get repository(): GitLabProjectDC | null {
    const cachedProject = this.globals.stores.repository.project;
    const projectId = this.projectId;

    if (cachedProject && projectId !== null && cachedProject.id === projectId) {
      return cachedProject;
    }

    return null;
  }

  @computed
  get mergeRequestIid(): number | null {
    const mergeRequestIid =
      this.globals.routes.mergeRequest.params?.mergeRequestIid;

    if (!mergeRequestIid) {
      return null;
    }

    const iid = Number(mergeRequestIid);
    return Number.isNaN(iid) ? null : iid;
  }

  @computed
  get isMergeRequestDetailOpen() {
    return this.globals.routes.mergeRequest.isOpened;
  }

  @computed
  get openMergeRequestCount() {
    return this.openMergeRequestsPreview.data?.length;
  }

  sectionHref(route: Pick<Workspace['routes']['repository'], 'createUrl'>) {
    return route.createUrl(
      { projectId: this.projectIdParam },
      undefined,
      false,
    );
  }

  @computed
  get commitSha() {
    const route = this.globals.routes.projectResource;
    const params = route?.params;
    return route?.isOpened &&
      params?.resource === 'commit' &&
      params.value &&
      /^[0-9a-f]{7,64}$/i.test(params.value)
      ? params.value
      : null;
  }

  @computed get commitLabel() {
    return this.commitSha
      ? `${t('common.commit')} ${this.commitSha.slice(0, 8)}`
      : null;
  }

  @computed
  get currentPageTitle() {
    const { routes } = this.globals;
    return (
      this.commitLabel ??
      this.currentSection?.label ??
      this.repository?.name ??
      routes.group.params?.groupPath ??
      (routes.userAnalytics.isOpened
        ? t('analytics.userAnalytics')
        : undefined) ??
      routes.user.params?.userRef ??
      routes.forgeRepository.params?.repo ??
      t('workbench.overview')
    );
  }

  @computed
  get projectSections() {
    return [
      ['repository', 'workbench.overview', BookOpen, this.openRepository],
      ['files', 'common.files', Code, this.openFiles],
      ['versions', 'versions.title', Tag, this.openVersions],
      [
        'mergeRequests',
        'common.mergeRequests',
        CodePullRequest,
        this.openMergeRequests,
      ],
      ['issues', 'issues.title', CircleExclamation, this.openIssues],
      ['pipelines', 'pipelines.pipelines', Timeline, this.openPipelines],
      ['environments', 'environments.title', Layers, this.openEnvironments],
      ['team', 'team.title', Persons, this.openTeam],
      ['analytics', 'analytics.analytics', ChartLine, this.openAnalytics],
      ['projectSettings', 'settings.title', Gear, this.openProjectSettings],
    ] as const;
  }

  @computed
  get currentProjectSection() {
    const { routes } = this.globals;
    return this.projectSections.find(([id]) => {
      if (id === 'repository')
        return (
          routes.repository.isOpened && !routes.repository.hasOpenedChildren
        );
      if (id === 'mergeRequests' && routes.mergeRequest.isOpened) return true;
      if (id === 'files' && this.commitSha && !this.globals.query.data.remote)
        return true;
      if (id === 'issues' && routes.issue.isOpened) return true;
      if (id === 'environments' && routes.environment.isOpened) return true;
      return routes[id].isOpened;
    });
  }

  @computed
  get currentSection() {
    const section = this.currentProjectSection;
    if (!section || section[0] === 'repository') return null;
    const [id, label, , open] = section;
    return {
      label: t(label),
      open,
      href: this.sectionHref(this.globals.routes[id]),
    };
  }

  @computed
  get showMergeRequestBreadcrumb() {
    return this.isMergeRequestDetailOpen && this.mergeRequestIid !== null;
  }

  @computed
  get repositoryBreadcrumb() {
    if (!this.showRepositoryBreadcrumbs) {
      return null;
    }

    return this.repository;
  }

  @computed
  get showRepositoryBreadcrumbs() {
    return (
      (this.globals.routes.repository.isOpened ||
        this.globals.routes.repository.hasOpenedChildren) &&
      this.repository !== null &&
      this.projectId !== null
    );
  }

  @computed
  get projectIdParam() {
    return this.projectId !== null ? String(this.projectId) : '';
  }

  @action
  setDraftGitlabUrl(value: string) {
    this.draftGitlabUrl = value;
  }

  @action
  setDraftGitToken(value: string) {
    this.draftGitToken = value;
  }

  @action
  setDraftJiraUrl(value: string) {
    this.draftJiraUrl = value;
  }

  @action
  setDraftProvider(provider: ForgeProvider) {
    if (this.draftConnectionId || this.draftProvider === provider) return;
    this.draftProvider = provider;
    this.draftGitToken = '';
  }

  @action
  setDraftBitbucketEmail(email: string) {
    this.draftBitbucketEmail = email;
  }

  @action
  setDraftBitbucketWorkspace(workspace: string) {
    this.draftBitbucketWorkspace = workspace;
  }

  @actionBound
  openSettings(section = this.appSettings.section) {
    this.setSettingsSection(section);
    this.appSettings.show();
    void this.appSettings.refreshSystemLinks();
  }

  @actionBound
  openAccountsSettings() {
    this.openSettings('accounts');
  }

  @actionBound
  setSettingsSection(section: SettingsSection) {
    if (
      section === 'accounts' &&
      (this.appSettings.section !== section ||
        !this.appSettings.dialog.current?.open)
    ) {
      this.setConnectionDraft(this.globals.stores.settings.activeForgeItem);
    }
    this.appSettings.setSection(section);
  }

  @actionBound
  selectConnection(id: string) {
    const settings = this.globals.stores.settings;
    const item = settings.allConnections.find((item) => item.id === id);
    if (!item) return;
    this.setConnectionDraft(item);
  }

  @actionBound
  selectNewConnection() {
    this.setConnectionDraft(null);
    this.connectionUrlInput.current?.focus();
  }

  @actionBound
  saveConnection() {
    if (!this.canSubmitConnection) return;
    const settings = this.globals.stores.settings;
    const saved = this.cloudDraft
      ? settings.saveCloudConnection(
          this.cloudDraft,
          this.draftConnectionId ?? undefined,
        )
      : this.draftConnectionId
        ? settings.updateConnection(
            this.draftConnectionId,
            this.draftGitlabUrl,
            this.draftGitToken,
            this.draftJiraUrl,
          )
        : settings.addConnection(
            this.draftGitlabUrl,
            this.draftGitToken,
            this.draftJiraUrl,
          );
    if (saved) {
      if (!this.draftConnectionId && settings.selectedId) {
        this.globals.navigation.tabState.openHome(settings.selectedId);
      }
      this.appSettings.dialog.current?.close();
    }
  }

  @actionBound
  removeConnection() {
    if (!this.draftConnectionId) return;
    const settings = this.globals.stores.settings;
    const wasActive = settings.activeSession?.id === this.draftConnectionId;
    settings.removeConnection(this.draftConnectionId);
    const selected = settings.allConnections.find(
      ({ id }) => id === settings.selectedId,
    );
    if (wasActive) this.globals.navigation.tabState.openHome(selected?.id);
    this.setConnectionDraft(
      wasActive ? (selected ?? null) : settings.activeForgeItem,
    );
  }

  @action
  private setConnectionDraft(item: ForgeConnection | null) {
    this.draftConnectionId = item?.id ?? null;
    this.draftProvider = item?.provider ?? 'gitlab';
    this.draftGitlabUrl = item?.gitlabUrl ?? '';
    this.draftGitToken = item?.gitToken ?? '';
    this.draftJiraUrl = item?.jiraUrl ?? '';
    this.draftBitbucketEmail = item?.email ?? '';
    this.draftBitbucketWorkspace = item?.workspace ?? '';
  }

  @actionBound
  openHome() {
    this.globals.navigation.tabState.openHome();
  }

  @actionBound
  openRepository() {
    const projectId = this.projectIdParam;
    if (!projectId) {
      return;
    }

    void this.globals.routes.repository.open({ projectId });
  }

  @actionBound
  openFiles() {
    const projectId = this.projectIdParam;
    if (!projectId) {
      return;
    }

    void this.globals.routes.files.open({ projectId });
  }

  @actionBound
  openVersions() {
    const projectId = this.projectIdParam;
    if (!projectId) return;
    this.globals.navigation.mergeRequests.rememberReviewPosition();
    void this.globals.routes.versions.open(
      { projectId },
      { mergeQuery: false },
    );
  }

  @actionBound
  openMergeRequests() {
    const projectId = this.projectIdParam;
    if (!projectId) {
      return;
    }

    void this.globals.routes.mergeRequests.open({ projectId });
  }

  @actionBound
  openIssues() {
    const projectId = this.projectIdParam;
    if (!projectId) return;
    this.globals.navigation.mergeRequests.rememberReviewPosition();
    void this.globals.routes.issues.open({ projectId }, { mergeQuery: false });
  }

  @actionBound
  openPipelines() {
    const projectId = this.projectIdParam;
    if (!projectId) {
      return;
    }

    this.globals.navigation.mergeRequests.rememberReviewPosition();
    void this.globals.routes.pipelines.open({ projectId });
  }

  @actionBound
  openEnvironments() {
    const projectId = this.projectIdParam;
    if (!projectId) return;
    this.globals.navigation.mergeRequests.rememberReviewPosition();
    void this.globals.routes.environments.open(
      { projectId },
      { mergeQuery: false },
    );
  }

  @actionBound
  openTeam() {
    const projectId = this.projectIdParam;
    if (!projectId) return;
    this.globals.navigation.mergeRequests.rememberReviewPosition();
    void this.globals.routes.team.open({ projectId }, { mergeQuery: false });
  }

  @actionBound
  openProjectSettings() {
    const projectId = this.projectIdParam;
    if (projectId)
      void this.globals.routes.projectSettings.open(
        { projectId },
        { mergeQuery: false },
      );
  }

  @actionBound
  openAnalytics() {
    const projectId = this.projectIdParam;
    if (!projectId) {
      return;
    }

    void this.globals.routes.analytics.open({ projectId });
  }
}
