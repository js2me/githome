import { actionBound, computed } from '@xmob/core';
import type { ViewModelParams } from 'mobx-view-model';
import { isPipelineActive } from '@/entities/gitlab-pipelines/model/is-pipeline-active';
import { createPipelinesTabState } from '@/features/workspace-navigation/model/pipelines/pipelines-tab-state';
import {
  type Workspace,
  WorkspaceVM,
} from '@/features/workspace-navigation/model/workspace';
import type {
  GitLabJobDC,
  GitLabPipelineDC,
} from '@/shared/api/gitlab/data-contracts';
import {
  createPipelineJobsQuery,
  createPipelineQuery,
} from '@/shared/api/gitlab/queries/pipelines';
import { gitlabCommitFilesHref } from '@/shared/lib/navigation/links/commit-files';
import type { RepositoryPageVM } from '../../../model/vm';
import { PipelineListKeyboard } from './list-keyboard';
import { PipelineList } from './pipeline-list';

export class PipelinesPageVM extends WorkspaceVM<{}, RepositoryPageVM> {
  readonly keyboard = new PipelineListKeyboard();
  readonly pipelineList: PipelineList;
  readonly jobs;
  readonly linkedPipelineQuery;
  private readonly emptyState = createPipelinesTabState();

  constructor(
    globals: Workspace,
    params: ViewModelParams<{}, RepositoryPageVM>,
  ) {
    super(globals, params);

    this.pipelineList = new PipelineList({
      globals,
      abortSignal: this.unmountSignal,
      projectId: () => this.parentViewModel.projectId,
      state: () => {
        const projectId = this.parentViewModel.projectId;
        const connectionId = globals.stores.settings.activeId;
        return connectionId &&
          projectId !== null &&
          globals.routes.pipelines.isOpened
          ? globals.navigation.pipelines.stateFor({ connectionId, projectId })
          : this.emptyState;
      },
      project: () => this.parentViewModel.project,
      defaultBranch: () =>
        this.parentViewModel.project?.default_branch?.trim() ?? null,
      canManagePipelines: () => {
        const permissions = this.parentViewModel.project?.permissions;
        const accessLevel = Math.max(
          permissions?.project_access?.access_level ?? 0,
          permissions?.group_access?.access_level ?? 0,
        );
        return accessLevel >= 30;
      },
    });

    this.linkedPipelineQuery = createPipelineQuery({
      globals,
      abortSignal: this.unmountSignal,
      params: () => {
        const { projectId } = this.parentViewModel;
        const pipelineId = this.linkedPipelineId;
        return (
          projectId !== null &&
          pipelineId !== null && {
            projectId: projectId,
            pipelineId: pipelineId,
          }
        );
      },
      queryOptions: {
        refetchInterval: ({ state }) => {
          const run = state.data as GitLabPipelineDC | undefined;
          return run && isPipelineActive(run.status) ? 5000 : false;
        },
      },
    });

    this.jobs = createPipelineJobsQuery({
      globals,
      abortSignal: this.unmountSignal,
      params: () => {
        const { projectId } = this.parentViewModel;
        const pipelineId = this.linkedPipelineId ?? this.selectedPipeline?.id;
        return (
          projectId !== null &&
          pipelineId !== undefined && { projectId, pipelineId }
        );
      },
      queryOptions: {
        refetchInterval: ({ state }) => {
          const run = this.selectedPipeline;
          const jobs = state.data as GitLabJobDC[] | undefined;
          return run &&
            (isPipelineActive(run.status) ||
              jobs?.some((job) => isPipelineActive(job.status)))
            ? 5000
            : false;
        },
      },
    });
  }

  protected willMount() {
    this.keyboard.connect(this.unmountSignal);
  }

  @computed
  private get linkedPipelineId() {
    const param = this.globals.query.data.pipeline;
    if (
      !this.globals.routes.pipelines.isOpened ||
      !/^[1-9][0-9]*$/.test(param ?? '')
    )
      return null;
    const id = Number(param);
    return Number.isSafeInteger(id) ? id : null;
  }

  @computed
  get linkedJobId() {
    const param = this.globals.query.data.job;
    if (this.linkedPipelineId === null || !/^[1-9][0-9]*$/.test(param ?? ''))
      return undefined;
    const id = Number(param);
    return Number.isSafeInteger(id) ? id : undefined;
  }

  @actionBound
  clearLinkedJob() {
    if (this.linkedJobId)
      this.globals.query.update({ job: null }, { replace: true });
  }

  @computed
  get selectedPipeline() {
    if (this.linkedPipelineId !== null) {
      return (
        this.linkedPipelineQuery.data ??
        this.pipelineList.pipelines.find(
          (run) => run.id === this.linkedPipelineId,
        ) ??
        null
      );
    }
    return this.pipelineList.selectedPipeline;
  }

  get projectPath() {
    return this.parentViewModel.project?.path_with_namespace;
  }

  isLoadingJobSummary(pipelineId: number) {
    // The REST list can arrive before we know the project path for GraphQL.
    return this.projectPath
      ? this.pipelineList.pipelineJobSummariesQuery.isLoading(pipelineId)
      : this.parentViewModel.isLoading;
  }

  commitFilesHref(run: GitLabPipelineDC) {
    return gitlabCommitFilesHref(
      run.project_id,
      this.globals.stores.settings.activeId,
      run.sha,
    );
  }

  @actionBound
  refreshDetails() {
    this.pipelineList.refresh();
    if (this.linkedPipelineId !== null) void this.linkedPipelineQuery.refetch();
    void this.jobs.refetch();
  }

  @actionBound
  openDetails(run: GitLabPipelineDC) {
    if (this.linkedPipelineId !== null) this.closeDetails();
    this.pipelineList.selectPipeline(run);
  }

  @actionBound
  closeDetails() {
    this.pipelineList.selectPipeline(null);
    if (this.linkedPipelineId !== null) {
      this.globals.query.update(
        { pipeline: null, job: null },
        { replace: true },
      );
    }
  }

  private jobScope(run: GitLabPipelineDC) {
    const connection = this.globals.stores.settings.activeConnection;
    return `${connection?.id}/${connection?.credentialsRevision}/${run.project_id}/${run.id}`;
  }

  pendingJobAction = (id: number) => {
    const run = this.selectedPipeline;
    return run
      ? this.pipelineList.jobRunner.pendingAction(this.jobScope(run), id)
      : undefined;
  };

  get jobActionError() {
    const run = this.selectedPipeline;
    return run && this.pipelineList.jobRunner.errorMessage(this.jobScope(run));
  }

  @actionBound
  async runJobs(jobs: readonly GitLabJobDC[]) {
    const run = this.selectedPipeline;
    const connection = this.globals.stores.settings.activeConnection;
    if (!run || !connection || this.pipelineList.busyPipelineId === run.id)
      return;

    const scope = this.jobScope(run);
    await this.pipelineList.jobRunner.run(jobs, {
      scope,
      connection,
      projectId: run.project_id,
      signal: this.unmountSignal,
      allowStatusFallback: this.pipelineList.canManageJobs,
      refresh: async () => {
        if (
          this.parentViewModel.projectId !== run.project_id ||
          scope !== this.jobScope(run)
        )
          return;
        const selected = this.selectedPipeline?.id === run.id;
        await Promise.all([
          this.pipelineList.pipelinesQuery.refetch(),
          this.pipelineList.pipelineJobSummariesQuery.refetch(run.id),
          selected && this.jobs.refetch(),
          selected &&
            this.linkedPipelineId === run.id &&
            this.linkedPipelineQuery.refetch(),
        ]);
      },
    });
  }

  @actionBound
  async deletePipeline(run: GitLabPipelineDC) {
    if (this.selectedPipeline?.id !== run.id) return;
    const scope = this.jobScope(run);
    if (
      (await this.pipelineList.runPipelineAction(run, 'delete')) &&
      scope === this.jobScope(run) &&
      this.selectedPipeline?.id === run.id
    )
      this.closeDetails();
  }

  @actionBound
  async runPipeline(run: GitLabPipelineDC, action: 'retry' | 'cancel') {
    await this.pipelineList.runPipelineAction(run, action);
    if (this.selectedPipeline?.id !== run.id) return;
    if (this.linkedPipelineId === run.id)
      void this.linkedPipelineQuery.refetch();
    await this.jobs.refetch();
  }
}
