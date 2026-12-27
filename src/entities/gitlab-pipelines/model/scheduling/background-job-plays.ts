import { actionBound, observable, runInAction } from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { createScopedQuery } from '@/shared/lib/query/create-scoped-query';
import {
  type PlayTarget,
  playScope,
  refreshPlayTarget,
} from './scheduled-job-plays';
import { hasBackgroundPlays, type QueueState, requestPlays } from './transport';

const key = (target: PlayTarget) => ['scheduled-plays', playScope(target)];

export class BackgroundJobPlays {
  readonly query;
  private readonly pending = observable.set<string>();
  private readonly errors = observable.map<string, string>();

  constructor(getTarget: () => PlayTarget | null, signal: AbortSignal) {
    this.query = createScopedQuery({
      abortSignal: signal,
      scope: () => hasBackgroundPlays && getTarget(),
      disabledKey: ['scheduled-plays', null],
      queryKey: key,
      queryFn: async (target, signal) => {
        const state = await requestPlays(target, 'list', undefined, signal);
        signal.throwIfAborted();
        const previous = queryClient.getQueryData<QueueState>(key(target));
        if (
          previous?.jobs.some(
            ({ id }) => !state.jobs.some((job) => job.id === id),
          )
        )
          void refreshPlayTarget(target);
        return state;
      },
      queryOptions: {
        // Listing and cancelling pending jobs work locally even when GitLab is offline.
        networkMode: 'always',
        refetchOnWindowFocus: 'always',
        refetchInterval: 5000,
        retry: false,
      },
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
      const data = await requestPlays(target, operation, id);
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
