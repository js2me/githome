import { actionBound, observable, runInAction } from 'mobx';
import { queryClient } from 'mobx-tanstack-query/preset';
import { createScopedQuery } from '@/shared/lib/query/create-scoped-query';
import { type PlayTarget, playScope } from './scheduled-job-plays';

export const hasPlayServer =
  import.meta.env.DEV || import.meta.env.VITE_ELECTRON === true;

interface QueueState {
  jobs: { id: number; playing: boolean }[];
  errors: string[];
}

const key = (target: PlayTarget) => ['scheduled-plays', playScope(target)];

async function request(
  target: PlayTarget,
  operation: 'list' | 'add' | 'cancel',
  jobId?: number,
  signal?: AbortSignal,
): Promise<QueueState> {
  const { projectId, projectPath, pipelineId, connection } = target;
  const response = await fetch('/githome-api/scheduled-plays', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'PRIVATE-TOKEN': connection.gitToken,
    },
    body: JSON.stringify({
      operation,
      projectId,
      projectPath,
      pipelineId,
      jobId,
      gitlabUrl: connection.gitlabUrl,
      account: connection.id,
    }),
    keepalive: operation !== 'list',
    redirect: 'error',
    signal,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export class BackgroundJobPlays {
  readonly query;
  private readonly pending = observable.set<string>();
  private readonly errors = observable.map<string, string>();

  constructor(getTarget: () => PlayTarget | null, signal: AbortSignal) {
    this.query = createScopedQuery({
      abortSignal: signal,
      scope: () => hasPlayServer && getTarget(),
      disabledKey: ['scheduled-plays', null],
      queryKey: key,
      queryFn: (target, signal) => request(target, 'list', undefined, signal),
      queryOptions: { refetchInterval: 5000, retry: false },
    });
  }

  entry(id: number) {
    return this.query.data?.jobs.find((job) => job.id === id);
  }
  busy(target: PlayTarget, id: number) {
    return (
      !this.query.data ||
      this.pending.has(`${playScope(target)}/${id}`) ||
      !!this.entry(id)?.playing
    );
  }
  error(target: PlayTarget) {
    return [
      this.errors.get(playScope(target)),
      this.query.error?.message,
      ...(this.query.data?.errors ?? []),
    ]
      .filter(Boolean)
      .join('\n');
  }

  @actionBound async change(
    target: PlayTarget,
    id: number,
    operation: 'add' | 'cancel',
  ) {
    const scope = playScope(target);
    const jobKey = `${scope}/${id}`;
    if (this.pending.has(jobKey)) return false;
    this.pending.add(jobKey);
    this.errors.delete(scope);
    try {
      const data = await request(target, operation, id);
      await queryClient.cancelQueries({ queryKey: key(target), exact: true });
      queryClient.setQueryData(key(target), data);
      return true;
    } catch (error) {
      runInAction(() => this.errors.set(scope, String(error)));
      return false;
    } finally {
      runInAction(() => this.pending.delete(jobKey));
    }
  }
}
