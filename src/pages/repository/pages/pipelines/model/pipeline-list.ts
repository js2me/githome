import type { InfiniteData } from '@tanstack/query-core';
import { actionBound, computed, observable, runInAction } from '@xmob/core';
import { isPipelineActive } from '@/entities/gitlab-pipelines/model/is-pipeline-active';
import { PipelineJobRunner } from '@/entities/gitlab-pipelines/model/pipeline-job-runner';
import type { PipelinesTabState } from '@/features/workspace-navigation/model/pipelines/pipelines-tab-state';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import {
  type GitLabMergeRequestDC,
  type GitLabPipelineDC,
  type GitLabPipelineVariableDC,
  type GitLabProjectDC,
  gitlabApi,
} from '@/shared/api/gitlab';
import { gitlabDelete } from '@/shared/api/gitlab/client';
import { createConnectionProfileQuery } from '@/shared/api/gitlab/queries/connection-profile-query';
import {
  createPipelineMergeRequestDetailsQuery,
  createPipelineUsersQuery,
  createProjectPipelinesQuery,
} from '@/shared/api/gitlab/queries/pipelines';
import { t } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { FetchPageResult } from '@/shared/lib/query/create-infinite-fetch-query';
import { createJobSummaries } from './job-summaries';

export interface PipelineListParams {
  globals: Workspace;
  abortSignal: AbortSignal;
  projectId: () => number | null;
  state: () => PipelinesTabState;
  project: () => GitLabProjectDC | null;
  defaultBranch: () => string | null;
  canManagePipelines: () => boolean;
}

export type PipelineAction = 'cancel' | 'retry' | 'delete';

const parsePipelineVariables = (input: string): GitLabPipelineVariableDC[] =>
  input
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => {
      const separatorIndex = line.indexOf('=');
      if (separatorIndex < 1) {
        throw new LocalizedError('pipelines.invalidVariable', { v1: line });
      }

      const key = line.slice(0, separatorIndex).trim();
      if (!key) {
        throw new LocalizedError('pipelines.invalidVariableKey', { v1: line });
      }

      return {
        key,
        value: line.slice(separatorIndex + 1),
        variable_type: 'env_var',
      };
    });

const canCancelStatus = (status: string) =>
  status !== 'canceling' && isPipelineActive(status);

export const getPipelineMergeRequestIid = (
  pipeline: GitLabPipelineDC,
): number | null => {
  const match = pipeline.ref.match(
    /^(?:refs\/)?merge-requests\/([1-9]\d*)\/(?:head|merge)$/,
  );
  return match?.[1] ? Number(match[1]) : null;
};

export class PipelineList {
  readonly pipelinesQuery;
  readonly mergeRequestDetailsQuery;
  readonly pipelineUsersQuery;
  readonly pipelineJobSummariesQuery;
  private readonly profileQuery;
  @observable accessor busyPipelineId: number | null = null;
  readonly jobRunner = new PipelineJobRunner();
  @observable private accessor actionErrorValue: Error | null = null;

  get state() {
    return this.params.state();
  }

  get projectId() {
    return this.params.projectId();
  }

  get actionError() {
    return this.actionErrorValue?.message ?? null;
  }
  @observable accessor isCreatingPipeline = false;
  @observable private accessor createPipelineErrorValue: Error | null = null;

  get createPipelineError() {
    return this.createPipelineErrorValue?.message ?? null;
  }

  constructor(private readonly params: PipelineListParams) {
    this.profileQuery = createConnectionProfileQuery(
      () => params.globals.stores.settings.activeConnection,
      params.abortSignal,
    );
    this.pipelinesQuery = createProjectPipelinesQuery({
      globals: params.globals,
      abortSignal: params.abortSignal,
      params: () => {
        const projectId = params.projectId();
        const username = this.state.onlyMine ? this.currentUsername : undefined;
        if (
          !params.globals.routes.pipelines.isOpened ||
          projectId === null ||
          (this.state.onlyMine && !username)
        ) {
          return false;
        }

        return {
          projectId,
          status: this.state.statusFilter || undefined,
          ref: this.state.refFilter || undefined,
          scope: this.state.latestByTag ? 'tags' : undefined,
          source: this.state.sourceFilter || undefined,
          username,
        };
      },
      queryOptions: {
        refetchOnWindowFocus: 'always',
        refetchOnReconnect: 'always',
        refetchInterval: ({ state }) => {
          if (state.error) return 30_000;
          const data = state.data as
            | InfiniteData<FetchPageResult<GitLabPipelineDC>, number>
            | undefined;
          return data?.pages.some((page) =>
            page.items.some((run) => isPipelineActive(run.status)),
          )
            ? 5000
            : 20_000;
        },
      },
    });

    this.mergeRequestDetailsQuery = createPipelineMergeRequestDetailsQuery({
      globals: params.globals,
      abortSignal: params.abortSignal,
      params: () => {
        const projectId = params.projectId();
        const iids = this.mergeRequestIids;
        return projectId === null || iids.length === 0
          ? false
          : { projectId, iids };
      },
    });

    this.pipelineUsersQuery = createPipelineUsersQuery({
      globals: params.globals,
      abortSignal: params.abortSignal,
      params: () => {
        const projectPath = params.project()?.path_with_namespace;
        const pipelineIds = this.pipelines
          .filter((run) => !run.user?.name && !run.user?.username)
          .map((run) => run.id);
        return projectPath && pipelineIds.length > 0
          ? { projectPath, pipelineIds }
          : false;
      },
    });

    this.pipelineJobSummariesQuery = createJobSummaries(
      params.abortSignal,
      () => {
        const connection = params.globals.stores.settings.activeConnection;
        const projectPath = params.project()?.path_with_namespace;
        return params.globals.routes.pipelines.isOpened &&
          connection &&
          projectPath
          ? { connection, projectPath, runs: this.pipelines }
          : null;
      },
    );
  }

  @computed
  get pipelines(): GitLabPipelineDC[] {
    return (this.pipelinesQuery.data?.pages ?? []).flatMap(
      (page) => page.items,
    );
  }

  @computed
  get selectedPipeline() {
    const opened = this.state.openedRun;
    return (
      opened && (this.pipelines.find((run) => run.id === opened.id) ?? opened)
    );
  }

  @computed
  get mergeRequestIids(): number[] {
    return [
      ...new Set(
        this.pipelines
          .map(getPipelineMergeRequestIid)
          .filter((iid): iid is number => iid !== null),
      ),
    ];
  }

  @computed
  get mergeRequestDetails(): Record<number, GitLabMergeRequestDC | null> {
    return this.mergeRequestDetailsQuery.data ?? {};
  }

  @computed
  private get currentUsername() {
    return this.profileQuery.data?.username?.trim() || undefined;
  }

  @computed
  get hasFilters() {
    return Boolean(
      this.state.statusFilter ||
        this.state.sourceFilter ||
        this.state.refFilter ||
        this.state.latestByTag ||
        this.state.onlyMine,
    );
  }

  @computed
  get isLoading() {
    if (this.state.onlyMine && !this.currentUsername)
      return this.profileQuery.isFetching;
    return this.pipelinesQuery.isLoading;
  }

  @computed
  get isFetchingNextPage() {
    return this.pipelinesQuery.isFetchingNextPage;
  }

  get hasNextPage() {
    return this.pipelinesQuery.hasNextPage;
  }

  @computed
  get canLoadMore() {
    return (
      this.hasNextPage &&
      !this.isLoading &&
      !this.pipelinesQuery.isFetching &&
      !this.isFetchingNextPage
    );
  }

  @computed
  get errorMessage() {
    if (this.state.onlyMine && !this.currentUsername) {
      return t('pipelines.couldNotIdentifyCurrentUser');
    }
    const error = this.pipelinesQuery.error;
    return error instanceof Error
      ? error.message
      : error
        ? t('pipelines.couldNotLoadPipelines')
        : null;
  }

  @computed
  get showLoadError() {
    return Boolean(this.errorMessage) && !this.isLoading;
  }

  @computed
  get showEmptyListMessage() {
    return !this.isLoading && !this.errorMessage && this.pipelines.length === 0;
  }

  @computed
  get canManagePipelines() {
    return this.params.canManagePipelines();
  }

  @computed
  get canLoadMoreLabel() {
    const loadedCount = this.pipelines.length;
    const total = this.pipelinesQuery.data?.pages[0]?.total;
    return total === null || total === undefined
      ? t('pipelines.loadMore', { v1: loadedCount })
      : t('pipelines.loadMoreOf', { v1: loadedCount, v2: total });
  }

  mergeRequestForPipeline(pipeline: GitLabPipelineDC) {
    const iid = getPipelineMergeRequestIid(pipeline);
    return iid === null ? null : (this.mergeRequestDetails[iid] ?? null);
  }

  userForPipeline(pipeline: GitLabPipelineDC) {
    return pipeline.user?.name || pipeline.user?.username
      ? pipeline.user
      : this.pipelineUsersQuery.data?.[pipeline.id];
  }

  canDeleteRun(pipeline: GitLabPipelineDC) {
    const project = this.params.project();
    const permissions = project?.permissions;
    return (
      project?.id === pipeline.project_id &&
      project.id === this.params.projectId() &&
      Number.isSafeInteger(pipeline.id) &&
      pipeline.id > 0 &&
      Math.max(
        permissions?.project_access?.access_level ?? 0,
        permissions?.group_access?.access_level ?? 0,
      ) >= 40
    );
  }

  isPipelineCancelable(pipeline: GitLabPipelineDC) {
    return this.params.canManagePipelines() && canCancelStatus(pipeline.status);
  }

  isPipelineRetryable(pipeline: GitLabPipelineDC) {
    return (
      this.params.canManagePipelines() &&
      (pipeline.status === 'failed' || pipeline.status === 'canceled')
    );
  }

  get canManageJobs() {
    return this.params.canManagePipelines();
  }

  @actionBound
  setStatusFilter(status: string) {
    this.state.statusFilter = status;
  }

  @actionBound
  setSourceFilter(source: string) {
    this.state.sourceFilter = source;
  }

  @actionBound
  setOnlyMine(onlyMine: boolean) {
    this.state.onlyMine = onlyMine;
  }

  @actionBound
  clearFilters() {
    this.state.statusFilter = '';
    this.state.sourceFilter = '';
    this.state.onlyMine = false;
    this.state.latestByTag = false;
    this.state.refSearch = '';
    this.state.refFilter = '';
  }

  @actionBound
  setRefSearch(ref: string) {
    this.state.refSearch = ref;
  }

  @actionBound
  setLatestByTag(enabled: boolean) {
    this.state.latestByTag = enabled;
  }

  @actionBound
  selectRefFilter(ref: string, kind: 'branches' | 'tags') {
    this.state.refSearch = ref;
    this.state.latestByTag = kind === 'tags';
    this.applyRefFilter();
  }

  @actionBound
  applyRefFilter() {
    this.state.refFilter = this.state.refSearch.trim();
  }

  @actionBound
  loadMore() {
    if (this.canLoadMore) {
      void this.pipelinesQuery.fetchNextPage();
    }
  }

  @actionBound
  refresh() {
    if (this.state.onlyMine && !this.currentUsername) {
      void this.profileQuery.refetch();
      return;
    }
    void this.pipelinesQuery.refetch();
    void this.pipelineJobSummariesQuery.refetch();
  }

  @actionBound
  selectPipeline(pipeline: GitLabPipelineDC | null) {
    this.state.openedRun = pipeline;
    this.actionErrorValue = null;
  }

  @actionBound
  openMergeRequest(iid: number) {
    const projectId = this.params.projectId();
    const project = this.params.project();
    const connectionId = this.params.globals.stores.settings.activeId;
    if (projectId === null || !project || !connectionId) {
      return;
    }

    this.params.globals.navigation.mergeRequests.open(
      connectionId,
      project,
      iid,
      this.mergeRequestDetails[iid]?.title ??
        t('pipelines.mergeRequest2', { v1: iid }),
    );
  }

  @actionBound
  async runPipelineAction(
    pipeline: GitLabPipelineDC,
    actionType: PipelineAction,
  ) {
    const projectId = this.params.projectId();
    const connection = this.params.globals.stores.settings.activeConnection;
    if (
      projectId === null ||
      !connection ||
      !this.params.canManagePipelines() ||
      this.busyPipelineId !== null ||
      this.jobRunner.hasPending
    ) {
      return;
    }

    if (actionType === 'delete' && !this.canDeleteRun(pipeline)) return;
    this.busyPipelineId = pipeline.id;
    this.actionErrorValue = null;

    try {
      if (actionType === 'delete') {
        await gitlabDelete(
          connection,
          `/projects/${projectId}/pipelines/${pipeline.id}`,
          this.params.abortSignal,
        );
        await this.pipelinesQuery.refetch();
        return true;
      }
      if (actionType === 'cancel') {
        await gitlabApi.cancelPipeline(
          connection,
          projectId,
          pipeline.id,
          this.params.abortSignal,
        );
      } else {
        await gitlabApi.retryPipeline(
          connection,
          projectId,
          pipeline.id,
          this.params.abortSignal,
        );
      }

      await Promise.all([
        this.pipelinesQuery.refetch(),
        this.pipelineJobSummariesQuery.refetch(pipeline.id),
      ]);
    } catch (error) {
      runInAction(() => {
        this.actionErrorValue =
          error instanceof Error
            ? error
            : new LocalizedError('common.couldNotCompleteTheAction');
      });
    } finally {
      runInAction(() => {
        this.busyPipelineId = null;
      });
    }
  }

  @actionBound
  toggleCreateForm() {
    this.state.isCreateFormOpen = !this.state.isCreateFormOpen;
    this.createPipelineErrorValue = null;
    if (this.state.isCreateFormOpen && !this.state.pipelineRef.trim()) {
      this.state.pipelineRef = this.params.defaultBranch() ?? '';
    }
  }

  @actionBound
  setPipelineRef(ref: string) {
    this.state.pipelineRef = ref;
  }

  @actionBound
  setVariablesText(value: string) {
    this.state.variablesText = value;
  }

  @actionBound
  async createPipeline() {
    const projectId = this.params.projectId();
    const connection = this.params.globals.stores.settings.activeConnection;
    const state = this.state;
    const ref = state.pipelineRef.trim();
    if (this.isCreatingPipeline) {
      return;
    }

    if (projectId === null || !connection) {
      this.createPipelineErrorValue = new LocalizedError(
        'pipelines.noActiveGitlabConnection',
      );
      return;
    }

    if (!this.params.canManagePipelines()) {
      this.createPipelineErrorValue = new LocalizedError(
        'pipelines.runningAPipelineRequiresTheDeveloperRole',
      );
      return;
    }

    if (!ref) {
      this.createPipelineErrorValue = new LocalizedError(
        'pipelines.enterABranchTagOrCommitSha',
      );
      return;
    }

    let variables: GitLabPipelineVariableDC[];
    try {
      variables = parsePipelineVariables(state.variablesText);
    } catch (error) {
      this.createPipelineErrorValue =
        error instanceof Error
          ? error
          : new LocalizedError('pipelines.checkTheVariableFormat');
      return;
    }

    this.isCreatingPipeline = true;
    this.createPipelineErrorValue = null;

    try {
      await gitlabApi.createPipeline(
        connection,
        projectId,
        ref,
        variables,
        this.params.abortSignal,
      );
      runInAction(() => {
        state.isCreateFormOpen = false;
        state.variablesText = '';
        if (this.state === state) this.clearFilters();
      });
      await this.pipelinesQuery.refetch();
    } catch (error) {
      runInAction(() => {
        this.createPipelineErrorValue =
          error instanceof Error
            ? error
            : new LocalizedError('pipelines.couldNotRunThePipeline');
      });
    } finally {
      runInAction(() => {
        this.isCreatingPipeline = false;
      });
    }
  }
}
