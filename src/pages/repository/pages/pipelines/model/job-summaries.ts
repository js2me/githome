import { computed, reaction } from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { isPipelineActive } from '@/entities/gitlab-pipelines/model/is-pipeline-active';
import type { GitLabPipelineDC } from '@/shared/api/gitlab/data-contracts';
import {
  getPipelineJobSummaries,
  type PipelineJobSummaries,
} from '@/shared/api/gitlab/endpoints/pipelines/overview/get-pipeline-job-summaries';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { createScopedQuery } from '@/shared/lib/query/create-scoped-query';

interface List {
  connection: GitLabConnection;
  projectPath: string;
  runs: readonly Pick<GitLabPipelineDC, 'id' | 'status' | 'updated_at'>[];
}

interface Target {
  id: number;
  status: string | null;
  updated_at?: string;
}

interface Snapshot {
  scope: string;
  settled: Partial<Record<number, Target & { expiresAt: number }>>;
  data: PipelineJobSummaries;
}

const activeInterval = 5000;
const retryInterval = 60_000;

function refreshAfter(target: Target, summary: PipelineJobSummaries[number]) {
  // Jobs downstream of a manual step can stay created indefinitely. The
  // pipeline list reports when the run starts again.
  if (
    target.status === null ||
    summary?.jobs.some(
      ({ status }) => status !== 'created' && isPipelineActive(status),
    )
  )
    return activeInterval;
  // A missing result or timestamp cannot prove the jobs are unchanged.
  return target.updated_at && summary?.jobs.length ? Infinity : retryInterval;
}

export function createJobSummaries(
  abortSignal: AbortSignal,
  getList: () => List | null,
) {
  // Keep only the last list. New runs, pagination and filters can all change
  // the batch without changing the jobs in a finished pipeline.
  let previous: Snapshot | undefined;
  const list = computed(() => {
    const source = getList();
    if (!source?.runs.length) return null;
    const { connection, projectPath, runs } = source;
    const key = [...gitlabConnectionKey(connection), projectPath];
    const targets = runs.map(({ id, status, updated_at }) =>
      isPipelineActive(status)
        ? { id, status: null }
        : { id, status, updated_at },
    );
    return {
      connection,
      projectPath,
      queryKey: ['pipeline-stage-job-summaries', ...key, targets],
      scope: JSON.stringify(key),
      targets,
    };
  });

  const query = createScopedQuery({
    abortSignal,
    disabledKey: ['pipeline-stage-job-summaries', null],
    scope: () => list.get(),
    queryKey: ({ queryKey }) => queryKey,
    queryFn: async (
      { connection, projectPath, queryKey, scope, targets },
      signal,
    ) => {
      const cached = previous?.scope === scope ? previous : undefined;
      const existing = queryClient.getQueryData<Snapshot>(queryKey);
      const data: PipelineJobSummaries = {};
      const settled: Snapshot['settled'] = {};
      const pending = new Map<number, Target>();
      const now = Date.now();
      for (const target of targets) {
        const { id } = target;
        const source =
          cached && Object.hasOwn(cached.data, id) ? cached : existing;
        const saved = source?.settled[id];
        if (source && Object.hasOwn(source.data, id))
          data[id] = source.data[id];
        if (
          saved &&
          saved.status === target.status &&
          saved.updated_at === target.updated_at &&
          saved.expiresAt > now
        ) {
          settled[id] = saved;
        } else {
          pending.set(id, target);
        }
      }
      const finish = (
        target: Target,
        summary: PipelineJobSummaries[number],
      ) => {
        const { id } = target;
        pending.delete(id);
        // A missing result ends loading, but should not erase a known chain.
        if (summary?.jobs.length || !data[id]?.jobs.length) data[id] = summary;
        const delay = refreshAfter(target, summary);
        if (delay !== activeInterval)
          settled[id] = { ...target, expiresAt: Date.now() + delay };
      };
      if (pending.size) {
        const updates = await getPipelineJobSummaries(
          connection,
          projectPath,
          [...pending.keys()],
          signal,
          (completed) => {
            if (signal.aborted) return;
            for (const [id, summary] of Object.entries(completed)) {
              const target = pending.get(Number(id));
              if (target) finish(target, summary);
            }
            if (!pending.size) return;
            // Reopening an interrupted list must resume the missing rows.
            queryClient.setQueryData<Snapshot>(
              queryKey,
              { scope, settled: { ...settled }, data: { ...data } },
              { updatedAt: 0 },
            );
          },
        );
        signal.throwIfAborted();
        for (const target of pending.values())
          finish(target, updates[target.id]);
      }
      return { scope, settled, data };
    },
    queryOptions: {
      staleTime: 10_000,
      retry: false,
      refetchOnWindowFocus: true,
      refetchInterval: ({ state }) => {
        if (state.error) return retryInterval;
        const snapshot = state.data as Snapshot | undefined;
        if (!snapshot) return false;
        let retry = false;
        for (const id of Object.keys(snapshot.data)) {
          const saved = snapshot.settled[Number(id)];
          if (!saved) return activeInterval;
          if (saved.expiresAt !== Infinity) retry = true;
        }
        return retry && retryInterval;
      },
    },
  });

  // A fresh cache hit skips queryFn. Keep it for the next page as well.
  reaction(
    () => query.data,
    (snapshot) => {
      if (snapshot) previous = snapshot;
    },
    { fireImmediately: true, signal: abortSignal },
  );

  return {
    get data() {
      return (
        query.data?.data ??
        (previous?.scope === list.get()?.scope ? previous?.data : undefined)
      );
    },
    isLoading(id: number) {
      return query.isFetching && !Object.hasOwn(this.data ?? {}, id);
    },
    refetch(id?: number) {
      // Keep the chain visible but retry a failed refresh until it succeeds.
      if (previous) {
        const settled = id === undefined ? {} : { ...previous.settled };
        if (id !== undefined) delete settled[id];
        previous = { ...previous, settled };
      }
      return query.refetch();
    },
  };
}
