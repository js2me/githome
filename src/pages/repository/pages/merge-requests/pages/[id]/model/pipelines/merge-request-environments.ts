import { actionBound, observable, runInAction } from 'mobx';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab';
import { pipelineProjectPath } from '@/shared/api/gitlab/endpoints/merge-requests/environments/environment-links';
import {
  getMergeRequestEnvironments,
  runEnvironmentAction,
} from '@/shared/api/gitlab/endpoints/merge-requests/environments/get-merge-request-environments';
import type { PipelineEnvironment } from '@/shared/api/gitlab/endpoints/merge-requests/environments/types';
import { defineGitlabApiQuery } from '@/shared/api/gitlab/queries/core/define-query';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import { t } from '@/shared/lib/i18n';
import type { Globals } from '@/shared/model/globals';
import type { SelectedPipeline } from './select-pipelines';

const createEnvironmentsQuery = defineGitlabApiQuery<
  PipelineEnvironment[],
  Parameters<typeof getMergeRequestEnvironments>[1]
>({
  queryKey: ({ connection, mrProjectPath, iid, merged, pipeline }) => [
    'merge-request-environments',
    ...gitlabConnectionKey(connection),
    mrProjectPath,
    iid,
    merged,
    pipeline.projectId,
    pipeline.pipelineId,
  ],
  queryFn: ({ connection, signal, ...context }) =>
    getMergeRequestEnvironments(connection, context, signal),
  queryOptions: { retry: false, staleTime: 10_000, refetchInterval: 30_000 },
});

type Action = 'deploy' | 'stop';

interface Options {
  globals: Globals;
  abortSignal: AbortSignal;
  context: () => { projectId: number; mr: GitLabMergeRequestDC } | null;
  currentPipeline: () => SelectedPipeline | undefined;
  projectPath: () => string;
  refreshPipelines: () => void;
}

export class MergeRequestEnvironments {
  readonly query;
  private readonly pending = observable.set<string>();
  @observable private accessor failure: {
    scope: string;
    environment: string;
    error: unknown;
  } | null = null;

  constructor(private readonly options: Options) {
    this.query = createEnvironmentsQuery({
      globals: options.globals,
      abortSignal: options.abortSignal,
      params: () => this.parameters,
    });
  }

  private get parameters() {
    const context = this.options.context();
    const current = this.options.currentPipeline();
    const mrProjectPath = this.options.projectPath();
    const connection = this.options.globals.stores.settings.activeConnection;
    if (!context || !current || !mrProjectPath || !connection) return null;
    const projectPath =
      current.projectId === context.projectId
        ? mrProjectPath
        : pipelineProjectPath(connection.gitlabUrl, current.pipeline.web_url);
    if (!projectPath) return null;
    const run = current.pipeline;
    return {
      mrProjectPath,
      iid: context.mr.iid,
      merged: context.mr.state === 'merged',
      pipeline: {
        projectId: current.projectId,
        projectPath,
        pipelineId: run.id,
        sha: run.sha,
        ref: run.ref,
        createdAt: run.created_at,
      },
    };
  }

  private get scope() {
    const connection = this.options.globals.stores.settings.activeConnection;
    const params = this.parameters;
    return params && connection
      ? JSON.stringify([
          ...gitlabConnectionKey(connection),
          params.mrProjectPath,
          params.iid,
          params.merged,
          params.pipeline.projectId,
          params.pipeline.pipelineId,
        ])
      : null;
  }

  get actionError() {
    const failure = this.failure;
    if (!failure || failure.scope !== this.scope) return null;
    return t('pipelines.jobActionError', {
      name: failure.environment,
      error:
        failure.error instanceof Error
          ? failure.error.message
          : t('common.couldNotCompleteTheAction'),
    });
  }

  isPending(environment: PipelineEnvironment) {
    return this.pending.has(`${this.scope}/${environment.id}`);
  }

  @actionBound
  async run(action: Action, environment: PipelineEnvironment) {
    const connection = this.options.globals.stores.settings.activeConnection;
    const target = environment[action];
    const scope = this.scope;
    if (!scope || !connection || !target || this.isPending(environment)) return;
    const key = `${scope}/${environment.id}`;
    const signal = this.options.abortSignal;
    this.failure = null;
    this.pending.add(key);
    try {
      await runEnvironmentAction(connection, action, target, signal);
      if (!signal.aborted && scope === this.scope) {
        this.options.refreshPipelines();
        await this.query.refetch();
      }
    } catch (error) {
      if (!signal.aborted && scope === this.scope)
        runInAction(() => {
          this.failure = { scope, environment: environment.name, error };
        });
    } finally {
      runInAction(() => this.pending.delete(key));
    }
  }
}
