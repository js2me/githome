import { actionBound, observable, runInAction } from '@xmob/core';
import { type GitLabJobDC, gitlabApi } from '@/shared/api/gitlab';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { t } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  type PipelineJobAction,
  pipelineJobAction,
} from './pipeline-job-action';

interface JobRunContext {
  scope: string;
  connection: GitLabConnection;
  projectId: number;
  signal: AbortSignal;
  refresh: () => Promise<unknown>;
  allowStatusFallback?: boolean;
  confirm?: (message: string) => boolean;
}

const operations = {
  play: 'playPipelineJob',
  retry: 'retryPipelineJob',
  cancel: 'cancelPipelineJob',
} as const;

const confirmJob = (message: string) =>
  typeof window !== 'undefined' && window.confirm(message);

export class PipelineJobRunner {
  private readonly pending = observable.map<string, PipelineJobAction>();
  private readonly errors = observable.map<
    string,
    { job: string; error: Error }
  >();

  get hasPending() {
    return this.pending.size > 0;
  }

  pendingAction(scope: string, id: number) {
    return this.pending.get(`${scope}/${id}`);
  }

  errorMessage(scope: string) {
    return [...this.errors]
      .filter(([key]) => key.startsWith(`${scope}/`))
      .map(([, { job, error }]) =>
        t('pipelines.jobActionError', { name: job, error: error.message }),
      )
      .join('\n');
  }

  @actionBound
  async run(jobs: readonly GitLabJobDC[], context: JobRunContext) {
    const {
      connection,
      projectId,
      scope,
      signal,
      refresh,
      confirm = confirmJob,
    } = context;
    if (signal.aborted) return;

    const seen = new Set<string>();
    const tasks = jobs.flatMap((job) => {
      const action = pipelineJobAction(job, context.allowStatusFallback);
      const key = `${scope}/${job.id}`;
      if (!action || this.pending.has(key) || seen.has(key)) return [];
      seen.add(key);
      return [{ job, action, key }];
    });
    if (
      !tasks.length ||
      !tasks.every(
        ({ job, action }) =>
          (action !== 'play' && action !== 'retry') ||
          !job.manual_confirmation ||
          confirm(job.manual_confirmation),
      )
    )
      return;

    for (const { key, action } of tasks) {
      this.pending.set(key, action);
      this.errors.delete(key);
    }

    try {
      const results = await Promise.all(
        tasks.map(async ({ job, action, key }) => {
          try {
            if (action === 'unschedule') {
              await gitlabApi.unschedulePipelineJob(connection, job.id, signal);
            } else {
              await gitlabApi[operations[action]](
                connection,
                projectId,
                job.id,
                signal,
              );
            }
            return true;
          } catch (error) {
            if (!signal.aborted)
              runInAction(() =>
                this.errors.set(key, {
                  job: job.name,
                  error:
                    error instanceof Error
                      ? error
                      : new LocalizedError('common.couldNotCompleteTheAction'),
                }),
              );
            return false;
          }
        }),
      );
      if (!signal.aborted && results.some(Boolean)) await refresh();
    } finally {
      runInAction(() => {
        for (const { key } of tasks) this.pending.delete(key);
      });
    }
  }
}
