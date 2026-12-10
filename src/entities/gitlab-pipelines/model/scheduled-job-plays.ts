import { actionBound, observable, runInAction } from 'mobx';
import { queryClient } from 'mobx-tanstack-query/preset';
import type { GitLabJobDC } from '@/shared/api/gitlab/data-contracts';
import { gitlabApi } from '@/shared/api/gitlab/index';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { PipelineJobRunner } from './pipeline-job-runner';

export interface PlayTarget {
  connection: GitLabConnection;
  projectId: number;
  projectPath: string;
  pipelineId: number;
  currentConnection: () => GitLabConnection | null;
}

interface Watch {
  ids: Set<number>;
  controller: AbortController;
}

export const playScope = (target: PlayTarget) =>
  JSON.stringify([
    target.connection.id,
    target.connection.gitlabUrl,
    target.connection.credentialsRevision,
    target.projectId,
    target.pipelineId,
  ]);

export const canSchedulePlay = (job: GitLabJobDC) =>
  job.manual === true &&
  job.status === 'created' &&
  !job.retried &&
  (job.kind == null || job.kind === 'build') &&
  job.action !== 'play';

export class ScheduledJobPlays {
  private readonly watches = observable.map<string, Watch>({}, { deep: false });
  readonly runner = new PipelineJobRunner();
  readonly readErrors = observable.map<string, string>();

  has(scope: string, id: number) {
    return this.watches.get(scope)?.ids.has(id) ?? false;
  }

  @actionBound
  cancel(scope: string, id: number) {
    const watch = this.watches.get(scope);
    if (!watch) return;
    watch.ids.delete(id);
    if (!watch.ids.size) {
      watch.controller.abort();
      this.watches.delete(scope);
    }
  }

  @actionBound
  add(target: PlayTarget, job: GitLabJobDC) {
    if (!canSchedulePlay(job)) return;
    const scope = playScope(target);
    const current = this.watches.get(scope);
    if (current) {
      current.ids.add(job.id);
      return;
    }
    const watch = {
      ids: observable.set([job.id]),
      controller: new AbortController(),
    };
    this.watches.set(scope, watch);
    this.readErrors.delete(scope);
    void this.poll(target, scope, watch);
  }

  private async poll(target: PlayTarget, scope: string, watch: Watch) {
    const { projectId, projectPath, pipelineId, connection } = target;
    const { signal } = watch.controller;
    const sameAccount = () => {
      const active = target.currentConnection();
      return (
        active?.id === connection.id &&
        active.gitlabUrl === connection.gitlabUrl &&
        active.credentialsRevision === connection.credentialsRevision
      );
    };
    try {
      while (!signal.aborted && sameAccount()) {
        const ids = [...watch.ids];
        const graph = await gitlabApi.getPipelineGraphMetadata(
          connection,
          projectPath,
          pipelineId,
          signal,
        );
        if (signal.aborted || !sameAccount()) break;
        for (const id of ids) {
          if (!watch.ids.has(id) || signal.aborted || !sameAccount()) continue;
          const job = graph.graphJobs.find((item) => item.id === id);
          if (job && canSchedulePlay(job)) continue;
          if (
            job?.action === 'play' &&
            job.status === 'manual' &&
            !job.retried &&
            job.kind === 'build'
          ) {
            await this.runner.run([job], {
              scope,
              projectId,
              connection,
              signal,
              allowStatusFallback: false,
              refresh: () =>
                Promise.all([
                  queryClient.invalidateQueries({
                    queryKey: [
                      'pipeline-jobs',
                      ...gitlabConnectionKey(connection),
                      projectId,
                      pipelineId,
                    ],
                  }),
                  queryClient.invalidateQueries({
                    queryKey: [
                      'pipeline-graph-metadata',
                      ...gitlabConnectionKey(connection),
                      projectPath,
                      pipelineId,
                    ],
                  }),
                ]),
            });
          }
          runInAction(() => watch.ids.delete(id));
        }
        if (!watch.ids.size || signal.aborted) break;
        await new Promise((resolve) => setTimeout(resolve, 5000));
      }
    } catch (error) {
      if (!signal.aborted && error instanceof Error)
        runInAction(() => this.readErrors.set(scope, error.message));
    } finally {
      if (this.watches.get(scope) === watch)
        runInAction(() => this.watches.delete(scope));
    }
  }
}

export const scheduledJobPlays = new ScheduledJobPlays();
