import { actionBound, computed } from '@xmob/core';
import type { GitLabReviewRow } from '@/entities/gitlab-merge-requests/model/review-rows';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab';
import { createProjectOpenMergeRequestsPreviewQuery } from '@/shared/api/gitlab/queries/merge-requests/list';
import { createRecentProjectPipelinesQuery } from '@/shared/api/gitlab/queries/pipelines';
import type { RepositoryPageVM } from './vm';

export class RecentActivityVM extends WorkspaceVM<{}, RepositoryPageVM> {
  private get queryParams() {
    const { projectId } = this.parentViewModel;
    return projectId === null ? false : { projectId };
  }

  readonly mergeRequests = createProjectOpenMergeRequestsPreviewQuery({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    params: () => this.queryParams,
  });

  readonly pipelines = createRecentProjectPipelinesQuery({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    params: () => this.queryParams,
  });

  @computed
  get mergeRequestRows(): GitLabReviewRow[] {
    const project = this.parentViewModel.project;
    if (!project) return [];
    return (this.mergeRequests.data ?? []).slice(0, 5).map((request) => ({
      ...request,
      project_id: project.id,
      projectPath: project.path_with_namespace,
    }));
  }

  @actionBound
  openMergeRequest({ iid, title }: GitLabMergeRequestDC) {
    const { project } = this.parentViewModel;
    const connectionId = this.globals.stores.settings.activeId;
    if (project && connectionId) {
      this.globals.navigation.mergeRequests.open(
        connectionId,
        project,
        iid,
        title,
      );
    }
  }

  @actionBound
  openMergeRequests() {
    void this.globals.routes.mergeRequests.open(
      { projectId: this.parentViewModel.projectIdParam },
      { mergeQuery: false },
    );
  }

  @actionBound
  openPipelines() {
    this.openPipeline();
  }

  openPipeline(id?: number) {
    void this.globals.routes.pipelines.open(
      { projectId: this.parentViewModel.projectIdParam },
      {
        mergeQuery: false,
        query: id === undefined ? {} : { pipeline: String(id) },
      },
    );
  }
}
