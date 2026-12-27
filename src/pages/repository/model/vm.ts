import { actionBound, computed } from '@xmob/core';
import {
  type Workspace,
  WorkspaceVM,
} from '@/features/workspace-navigation/model/workspace';
import type {
  GitLabProjectDC,
  GitLabProjectReadmeDC,
} from '@/shared/api/gitlab/data-contracts';
import { createProjectQuery } from '@/shared/api/gitlab/queries/projects';
import { t } from '@/shared/lib/i18n';
import { isReadUnavailable } from '@/shared/lib/query/transport-error';
import { ProjectReadmeModel } from './project-readme';

type SettingsSection = 'protection' | 'notifications' | 'auto-close';

export class RepositoryPageVM extends WorkspaceVM {
  private projectQuery!: ReturnType<typeof createProjectQuery>;
  private readmeModel!: ProjectReadmeModel;

  protected willMount() {
    const { globals } = this;

    this.projectQuery = createProjectQuery({
      globals,
      abortSignal: this.unmountSignal,
      params: () => {
        const projectId = this.projectId;
        if (projectId === null) {
          return false;
        }

        return {
          projectId: projectId,
        };
      },
    });

    this.readmeModel = new ProjectReadmeModel({
      globals,
      abortSignal: this.unmountSignal,
      projectId: () => this.projectId,
      defaultBranch: () => this.projectQuery.data?.default_branch,
    });

    globals.stores.repository.bindProject(
      () => this.projectQuery.data,
      this.unmountSignal,
    );
  }

  static resolveMergeRequestIid(globals: Workspace): number | null {
    const mergeRequestIid = globals.routes.mergeRequest.params?.mergeRequestIid;

    if (!mergeRequestIid) {
      return null;
    }

    const iid = Number(mergeRequestIid);
    return Number.isNaN(iid) ? null : iid;
  }

  @computed
  get projectId(): number | null {
    const projectId = this.globals.routes.repository.params?.projectId;
    if (!projectId) {
      return null;
    }

    const id = Number(projectId);
    return Number.isNaN(id) ? null : id;
  }

  @computed
  get projectIdParam(): string {
    return this.projectId !== null ? String(this.projectId) : '';
  }

  @computed
  get mergeRequestIid(): number | null {
    return RepositoryPageVM.resolveMergeRequestIid(this.globals);
  }

  @computed
  get selectedProject(): GitLabProjectDC | null {
    const projectId = this.projectId;
    if (projectId === null) {
      return null;
    }

    const fromQuery = this.projectQuery.data;
    if (fromQuery && fromQuery.id === projectId) {
      return fromQuery;
    }

    const cached = this.globals.stores.repository.project;
    if (!cached || cached.id !== projectId) {
      return null;
    }

    return cached;
  }

  @computed
  get isReadmeLoading() {
    return this.readmeModel.isLoading;
  }

  @computed
  get readmeErrorMessage() {
    return this.readmeModel.errorMessage;
  }

  @computed
  get project(): GitLabProjectDC | null {
    return this.projectQuery.data ?? this.selectedProject;
  }

  @computed
  get readme(): GitLabProjectReadmeDC | null {
    return this.readmeModel.readme;
  }

  @computed
  get isLoading() {
    return this.projectQuery.isLoading || this.projectQuery.isFetching;
  }

  @computed
  get projectUnavailable() {
    return isReadUnavailable(this.projectQuery);
  }

  @computed
  get errorMessage() {
    if (this.projectUnavailable)
      return this.project ? null : t('connection.notSaved');
    const error = this.projectQuery.error;
    if (!error) {
      return null;
    }

    return error instanceof Error
      ? error.message
      : t('repository.couldNotLoadTheRepository');
  }

  @computed
  get showReadmeMissing() {
    return (
      !this.isReadmeLoading && !this.readmeErrorMessage && this.readme === null
    );
  }

  @computed get settingsSection(): SettingsSection {
    const { section } = this.globals.query.data;
    return section === 'notifications' || section === 'auto-close'
      ? section
      : 'protection';
  }
  @actionBound showSettingsSection(section: SettingsSection) {
    this.globals.query.update(
      { section: section === 'protection' ? null : section },
      { replace: true },
    );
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
  openMergeRequests() {
    const projectId = this.projectIdParam;
    if (!projectId) {
      return;
    }

    void this.globals.routes.mergeRequests.open({ projectId });
  }

  @actionBound
  openPipelines() {
    const projectId = this.projectIdParam;
    if (!projectId) {
      return;
    }

    void this.globals.routes.pipelines.open({ projectId });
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
