import { actionBound, computed, observable, runInAction } from '@xmob/core';
import { isPipelineActive } from '@/entities/gitlab-pipelines/model/is-pipeline-active';
import { PipelineJobRunner } from '@/entities/gitlab-pipelines/model/pipeline-job-runner';
import {
  type GitLabJobDC,
  type GitLabPipelineDC,
  type GitLabPipelineRelationDC,
  type GitLabProjectDC,
  gitlabApi,
  normalizeGitlabBaseUrl,
} from '@/shared/api/gitlab';
import { defineGitlabQuery } from '@/shared/api/gitlab/queries/core/define-query';
import {
  createPipelineJobsQuery,
  createPipelineQuery,
} from '@/shared/api/gitlab/queries/pipelines';
import { parsePipelineLocation } from '@/shared/lib/gitlab/links/pipeline';
import { t } from '@/shared/lib/i18n';
import type { Globals } from '@/shared/model/globals';

const createRelatedProjectQuery = defineGitlabQuery<
  GitLabProjectDC,
  { project: string | number }
>(({ project }) => ({ path: `/projects/${encodeURIComponent(project)}` }));

type Target = GitLabPipelineRelationDC & { project: string | number };

export class RelatedPipelineRun {
  @observable private accessor stack: readonly Target[] = [];
  @observable accessor busy = false;
  @observable private accessor failure: {
    key: string;
    message: string;
  } | null = null;
  private readonly runner = new PipelineJobRunner();
  readonly projectQuery;
  readonly pipelineQuery;
  readonly jobsQuery;

  constructor(
    private readonly globals: Globals,
    private readonly signal: AbortSignal,
  ) {
    this.projectQuery = createRelatedProjectQuery({
      globals,
      abortSignal: signal,
      params: () => this.target && { project: this.target.project },
      queryOptions: { staleTime: 60_000 },
    });
    this.pipelineQuery = createPipelineQuery({
      globals,
      abortSignal: signal,
      params: () => this.params,
      queryOptions: {
        refetchInterval: ({ state }) =>
          isPipelineActive(
            (state.data as GitLabPipelineDC | undefined)?.status ?? '',
          )
            ? 5000
            : false,
      },
    });
    this.jobsQuery = createPipelineJobsQuery({
      globals,
      abortSignal: signal,
      params: () => this.params,
      queryOptions: {
        refetchInterval: ({ state }) =>
          isPipelineActive(this.pipeline?.status ?? '') ||
          (state.data as GitLabJobDC[] | undefined)?.some((job) =>
            isPipelineActive(job.status),
          )
            ? 5000
            : false,
      },
    });
  }

  @computed get target() {
    return this.stack.at(-1);
  }

  @computed get projectId() {
    return (
      this.target?.project_id ??
      (this.target ? this.projectQuery.data?.id : undefined)
    );
  }

  @computed get projectPath() {
    return (
      this.target?.project_path ?? this.projectQuery.data?.path_with_namespace
    );
  }

  @computed private get params() {
    return this.target && this.projectId != null
      ? { projectId: this.projectId, pipelineId: this.target.id }
      : false;
  }

  @computed get key() {
    const connection = this.globals.stores.settings.activeConnection;
    return `${connection?.id}/${connection?.credentialsRevision}/${this.target?.project}/${this.target?.id}`;
  }

  @computed get pipeline() {
    return this.target ? (this.pipelineQuery.data ?? this.target) : undefined;
  }

  @computed get jobs(): readonly GitLabJobDC[] {
    return this.target ? (this.jobsQuery.data ?? []) : [];
  }

  @computed get loading() {
    return (
      (this.projectId == null && this.projectQuery.isLoading) ||
      this.jobsQuery.isLoading
    );
  }

  @computed get refreshing() {
    return (
      this.projectQuery.isFetching ||
      this.jobsQuery.isFetching ||
      this.pipelineQuery.isFetching
    );
  }

  @computed get error() {
    const errors = [
      this.projectId == null && this.projectQuery.error,
      this.pipelineQuery.error,
      this.jobsQuery.error,
    ].flatMap((error) =>
      error
        ? [
            error instanceof Error
              ? error.message
              : t('pipelines.couldNotLoadThePipeline'),
          ]
        : [],
    );
    return [
      ...errors,
      this.failure?.key === this.key && this.failure.message,
      this.runner.errorMessage(this.key),
    ]
      .filter(Boolean)
      .join('\n');
  }

  @computed get canManage() {
    const permissions = this.projectQuery.data?.permissions;
    return (
      Math.max(
        permissions?.project_access?.access_level ?? 0,
        permissions?.group_access?.access_level ?? 0,
      ) >= 30
    );
  }

  @computed get pipelineAction() {
    const status = this.pipeline?.status;
    if (!status) return null;
    if (status !== 'canceling' && isPipelineActive(status)) {
      return this.canManage || this.target?.action === 'cancel'
        ? 'cancel'
        : null;
    }
    return (status === 'failed' || status === 'canceled') &&
      (this.canManage || this.target?.action === 'retry')
      ? 'retry'
      : null;
  }

  @computed get blocked() {
    return this.busy || this.runner.hasPending;
  }

  pendingJobAction = (id: number) => this.runner.pendingAction(this.key, id);

  projectFor(relation: GitLabPipelineRelationDC) {
    const connection = this.globals.stores.settings.activeConnection;
    const location = parsePipelineLocation(relation.web_url);
    const base =
      connection && URL.canParse(normalizeGitlabBaseUrl(connection.gitlabUrl))
        ? new URL(normalizeGitlabBaseUrl(connection.gitlabUrl))
        : undefined;
    const prefix = base ? base.pathname.replace(/\/$/, '') : '';
    let project =
      relation.project_id ??
      relation.project_path ??
      (location &&
      base?.origin === location.origin &&
      location.path.startsWith(`${prefix}/`)
        ? location.path.slice(prefix.length + 1)
        : undefined);
    if (typeof project === 'string' && !relation.project_path) {
      try {
        project = decodeURI(project);
      } catch {
        return;
      }
    }
    return project;
  }

  @actionBound
  open(relation: GitLabPipelineRelationDC, rootPipelineId: number) {
    const project = this.projectFor(relation);
    if (project === undefined) return;
    if (relation.id === rootPipelineId) {
      this.reset();
      return;
    }
    const ancestor = this.stack.findIndex(({ id }) => id === relation.id);
    this.stack =
      ancestor >= 0
        ? this.stack.slice(0, ancestor + 1)
        : [...this.stack, { ...relation, project }];
  }

  @actionBound back() {
    this.stack = this.stack.slice(0, -1);
  }

  @actionBound reset() {
    this.stack = [];
  }

  @actionBound refresh() {
    if (this.projectId == null) void this.projectQuery.refetch();
    else void this.refreshRun();
  }

  private async refreshRun() {
    await Promise.all([this.pipelineQuery.refetch(), this.jobsQuery.refetch()]);
  }

  @actionBound async runJobs(jobs: readonly GitLabJobDC[]) {
    const connection = this.globals.stores.settings.activeConnection;
    const projectId = this.projectId;
    if (!connection || projectId == null || this.busy) return;
    const scope = this.key;
    await this.runner.run(jobs, {
      scope,
      projectId,
      connection,
      signal: this.signal,
      allowStatusFallback: this.canManage,
      refresh: async () => {
        if (scope === this.key) await this.refreshRun();
      },
    });
  }

  @actionBound async runPipelineAction() {
    const connection = this.globals.stores.settings.activeConnection;
    const params = this.params;
    const action = this.pipelineAction;
    if (!connection || !params || !action || this.blocked) return;
    const key = this.key;
    this.busy = true;
    this.failure = null;
    try {
      const send =
        action === 'cancel'
          ? gitlabApi.cancelPipeline
          : gitlabApi.retryPipeline;
      await send(connection, params.projectId, params.pipelineId, this.signal);
      if (!this.signal.aborted && this.key === key) await this.refreshRun();
    } catch (error) {
      if (!this.signal.aborted)
        runInAction(() => {
          this.failure = {
            key,
            message:
              error instanceof Error
                ? error.message
                : t('common.couldNotCompleteTheAction'),
          };
        });
    } finally {
      runInAction(() => {
        this.busy = false;
      });
    }
  }
}
