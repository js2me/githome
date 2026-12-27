import { actionBound, observable, runInAction } from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { projectResourceLinks } from '@/features/workspace-navigation/model/links/project-resource';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import { gitlabPost } from '@/shared/api/gitlab/client';
import { getDeploymentHistory } from '@/shared/api/gitlab/endpoints/environments/history';
import { environmentJobId } from '@/shared/api/gitlab/endpoints/environments/paths';
import type {
  EnvironmentDeployment,
  EnvironmentJob,
} from '@/shared/api/gitlab/endpoints/environments/types';
import {
  gitlabConnectionKey,
  gitlabRestResourceKey,
} from '@/shared/api/gitlab/queries/core/keys';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { t } from '@/shared/lib/i18n';
import { createScopedQuery } from '@/shared/lib/query/create-scoped-query';
import { VM } from '@/shared/lib/view-models/vm';

export interface HistoryTarget {
  connection: GitLabConnection;
  projectId: number;
  projectPath: string;
  environmentId: number;
  environmentName: string;
  canManage: boolean;
}

export interface HistoryAction {
  kind: 'play' | 'retry';
  jobId: number;
  name: string;
  deployment: EnvironmentDeployment;
}

export class DeploymentHistoryVM extends VM<{
  target: HistoryTarget;
  workspace: Workspace;
}> {
  @observable accessor orderBy: 'created' | 'finished' = 'created';
  @observable accessor direction: 'asc' | 'desc' = 'desc';
  @observable accessor page = 1;
  @observable accessor action: HistoryAction | null = null;
  @observable accessor pending = false;
  @observable accessor error = '';
  private readonly cursors = observable.map<number, string>();

  get target() {
    return this.payload.target;
  }

  private get key() {
    const { connection, projectId, environmentId } = this.target;
    return [
      'deployment-history',
      ...gitlabConnectionKey(connection),
      projectId,
      environmentId,
    ] as const;
  }

  readonly history = createScopedQuery({
    abortSignal: this.unmountSignal,
    scope: () => ({
      ...this.target,
      orderBy: this.orderBy,
      direction: this.direction,
      page: this.page,
      cursor: this.cursors.get(this.page),
    }),
    disabledKey: ['deployment-history', null],
    queryKey: (scope) => [
      ...this.key,
      scope.orderBy,
      scope.direction,
      scope.page,
      scope.cursor ?? null,
    ],
    queryFn: ({ connection, ...scope }, signal) =>
      getDeploymentHistory(connection, scope, signal),
    queryOptions: { retry: false, refetchInterval: 10_000 },
  });

  @actionBound
  sort(value: 'created' | 'finished') {
    this.orderBy = value;
    this.resetPage();
  }

  @actionBound
  reverse() {
    this.direction = this.direction === 'asc' ? 'desc' : 'asc';
    this.resetPage();
  }

  private resetPage() {
    this.cursors.clear();
    this.page = 1;
    this.select(null);
  }

  @actionBound
  next() {
    const history = this.history.data;
    if (!history?.hasNextPage || this.history.isFetching) return;
    if (history.nextCursor) this.cursors.set(this.page + 1, history.nextCursor);
    this.page += 1;
    this.select(null);
  }

  @actionBound
  previous() {
    if (this.page <= 1 || this.history.isFetching) return;
    this.page -= 1;
    this.select(null);
  }

  @actionBound
  select(action: HistoryAction | null) {
    if (this.pending) return;
    this.action = action;
    this.error = '';
  }

  get links() {
    return projectResourceLinks(this.payload.workspace, this.target);
  }

  retry(deployment: EnvironmentDeployment): HistoryAction | undefined {
    const { deployable: job } = deployment;
    const { connection, projectPath, canManage } = this.target;
    if (!job) return;
    let id = environmentJobId(
      connection.gitlabUrl,
      projectPath,
      'retry',
      job.retry_path,
    );
    if (
      !id &&
      !job.retry_path &&
      canManage &&
      job.id &&
      Number.isSafeInteger(job.id) &&
      job.id > 0 &&
      !['running', 'pending', 'preparing', 'scheduled'].includes(
        job.status ?? deployment.status,
      )
    ) {
      const path = job.web_path ?? job.web_url;
      id = path
        ? environmentJobId(
            connection.gitlabUrl,
            projectPath,
            'retry',
            `${path.replace(/\/$/, '')}/retry`,
          )
        : job.id;
    }
    if (id) return { kind: 'retry', jobId: id, name: job.name, deployment };
  }

  play(
    job: EnvironmentJob,
    deployment: EnvironmentDeployment,
  ): HistoryAction | undefined {
    const { connection, projectPath } = this.target;
    const id = environmentJobId(
      connection.gitlabUrl,
      projectPath,
      'play',
      job.play_path,
    );
    if (id) return { kind: 'play', jobId: id, name: job.name, deployment };
  }

  @actionBound
  async run() {
    const action = this.action;
    if (!action || this.pending) return;
    const { connection, projectId } = this.target;
    const signal = this.unmountSignal;
    this.pending = true;
    this.error = '';
    try {
      await gitlabPost(
        connection,
        `/projects/${projectId}/jobs/${action.jobId}/${action.kind}`,
        {},
        signal,
      );
      if (signal.aborted) return;
      runInAction(() => {
        this.action = null;
        this.cursors.clear();
        this.page = 1;
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: this.key }),
        queryClient.invalidateQueries({
          queryKey: [
            'project-environments',
            ...gitlabConnectionKey(connection),
            projectId,
          ],
        }),
        queryClient.invalidateQueries({
          queryKey: gitlabRestResourceKey(
            connection,
            `/projects/${projectId}/deployments`,
          ),
        }),
      ]);
    } catch (error) {
      if (!signal.aborted)
        runInAction(() => {
          this.error =
            error instanceof Error
              ? error.message
              : t('common.couldNotCompleteTheAction');
        });
    } finally {
      runInAction(() => {
        this.pending = false;
      });
    }
  }
}
