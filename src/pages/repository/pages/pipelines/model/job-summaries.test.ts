import {
  environmentManager,
  focusManager,
  isServer,
} from '@tanstack/query-core';
import { observable, runInAction } from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  getPipelineJobSummaries,
  type PipelineJobSummaries,
} from '@/shared/api/gitlab/endpoints/pipelines/overview/get-pipeline-job-summaries';
import { createJobSummaries } from './job-summaries';

vi.mock(
  '@/shared/api/gitlab/endpoints/pipelines/overview/get-pipeline-job-summaries',
  () => ({
    getPipelineJobSummaries: vi.fn(),
  }),
);

const connection = {
  id: 'account',
  gitlabUrl: 'https://gitlab.test',
  gitToken: 'fixture',
};
const run = (id: number, status = 'success', updated_at = 'first') => ({
  id,
  status,
  updated_at,
});
const summary = (id: number, status = 'success') => ({
  stageOrder: ['test'],
  jobs: [
    {
      id,
      name: 'tests',
      status,
      stage: 'test',
      startedAt: null,
      finishedAt: null,
    },
  ],
});
const load = vi.mocked(getPipelineJobSummaries);
const batches = () => load.mock.calls.map(([, , ids]) => ids);
let lifecycle: AbortController;

beforeEach(() => {
  lifecycle = new AbortController();
  vi.useFakeTimers();
  environmentManager.setIsServer(() => false);
  load.mockImplementation(async (_, __, ids) =>
    Object.fromEntries(ids.map((id) => [id, summary(id)])),
  );
});

afterEach(() => {
  lifecycle.abort();
  queryClient.clear();
  environmentManager.setIsServer(() => isServer);
  focusManager.setFocused(undefined);
  vi.useRealTimers();
  vi.resetAllMocks();
});

it('shows only finished rows while loading and keeps them if a later page fails', async () => {
  const last = Promise.withResolvers<PipelineJobSummaries>();
  load.mockReturnValueOnce(last.promise);
  const query = createJobSummaries(lifecycle.signal, () => ({
    connection,
    projectPath: 'group/project',
    runs: [run(1), run(2), run(3), run(4)],
  }));
  expect(query.isLoading(1)).toBe(true);
  const progress = load.mock.calls[0][4]!;
  progress({ 1: summary(1), 2: undefined, 3: { jobs: [], stageOrder: [] } });
  expect(query.data?.[1]).toEqual(summary(1));
  expect(query.isLoading(1)).toBe(false);
  expect(query.isLoading(2)).toBe(false);
  expect(query.isLoading(3)).toBe(false);
  expect(query.isLoading(4)).toBe(true);

  last.reject(new Error('GitLab unavailable'));
  await vi.advanceTimersByTimeAsync(0);
  expect(query.isLoading(4)).toBe(false);
  expect(query.data?.[1]).toEqual(summary(1));
  await vi.advanceTimersByTimeAsync(60_000);
  expect(batches()).toEqual([
    [1, 2, 3, 4],
    [2, 3, 4],
  ]);
  expect(query.data?.[4]).toEqual(summary(4));
});

it('holds the last good chain through background refresh, missing jobs and pagination', async () => {
  const runs = observable.box([run(1)]);
  const query = createJobSummaries(lifecycle.signal, () => ({
    connection,
    projectPath: 'group/project',
    runs: runs.get(),
  }));
  await vi.advanceTimersByTimeAsync(0);
  const delayed = Promise.withResolvers<PipelineJobSummaries>();
  load.mockReturnValueOnce(delayed.promise);
  const refresh = query.refetch();
  expect(query.isLoading(1)).toBe(false);
  expect(query.data?.[1]).toEqual(summary(1));
  delayed.resolve({ 1: { jobs: [], stageOrder: [] } });
  await refresh;
  expect(query.data?.[1]).toEqual(summary(1));
  await vi.advanceTimersByTimeAsync(60_000);
  expect(batches()).toEqual([[1], [1], [1]]);

  load.mockRejectedValueOnce(new Error('Page 2 failed'));
  runInAction(() => runs.set([run(1), run(2)]));
  expect(query.isLoading(1)).toBe(false);
  expect(query.isLoading(2)).toBe(true);
  await vi.advanceTimersByTimeAsync(0);
  expect(query.data?.[1]).toEqual(summary(1));
  expect(query.isLoading(2)).toBe(false);
  expect(batches().at(-1)).toEqual([2]);
});

it('reopens a cached list without hiding or fetching finished rows when adding a page', async () => {
  const runs = observable.box([run(1), run(2)]);
  const list = () => ({
    connection,
    projectPath: 'group/project',
    runs: runs.get(),
  });
  const first = new AbortController();
  createJobSummaries(first.signal, list);
  await vi.advanceTimersByTimeAsync(0);
  first.abort();
  const query = createJobSummaries(lifecycle.signal, list);
  expect(query.data?.[1]).toEqual(summary(1));
  expect(batches()).toEqual([[1, 2]]);

  runInAction(() => runs.set([run(1), run(2), run(3)]));
  expect(query.data?.[1]).toEqual(summary(1));
  expect(query.isLoading(3)).toBe(true);
  await vi.advanceTimersByTimeAsync(0);
  expect(batches()).toEqual([[1, 2], [3]]);
});

it('resumes an interrupted list and ignores late progress from the old request', async () => {
  const list = () => ({
    connection,
    projectPath: 'group/project',
    runs: [run(1), run(2)],
  });
  const first = new AbortController();
  const old = Promise.withResolvers<PipelineJobSummaries>();
  load.mockReturnValueOnce(old.promise);
  createJobSummaries(first.signal, list);
  const progress = load.mock.calls[0][4]!;
  progress({ 1: summary(1) });
  first.abort();

  const query = createJobSummaries(lifecycle.signal, list);
  expect(query.data?.[1]).toEqual(summary(1));
  expect(query.isLoading(2)).toBe(true);
  progress({ 2: summary(2, 'failed') });
  old.resolve({ 2: summary(2, 'failed') });
  await vi.advanceTimersByTimeAsync(0);
  expect(batches()).toEqual([[1, 2], [2]]);
  expect(query.data?.[2]).toEqual(summary(2));
});

it('polls only active runs and reads their final jobs once, even after more rows arrive', async () => {
  const runs = observable.box([run(1), run(2, 'running')]);
  const query = createJobSummaries(lifecycle.signal, () => ({
    connection,
    projectPath: 'group/project',
    runs: runs.get(),
  }));
  await vi.advanceTimersByTimeAsync(5_000);
  expect(batches()).toEqual([[1, 2], [2]]);
  expect(query.data?.[1]).toEqual(summary(1));

  runInAction(() => runs.set([run(1), run(2), run(3)]));
  expect(query.data?.[1]).toEqual(summary(1));
  await vi.advanceTimersByTimeAsync(60_000);
  expect(batches()).toEqual([[1, 2], [2], [2, 3]]);
  runInAction(() => runs.set([run(1, 'success', 'retry'), run(2), run(3)]));
  await vi.advanceTimersByTimeAsync(0);
  expect(batches().at(-1)).toEqual([1]);
  await query.refetch(3);
  expect(batches().at(-1)).toEqual([3]);
  await query.refetch();
  expect(batches().at(-1)).toEqual([1, 2, 3]);
});

it('keeps running jobs fresh but stops for blocked manual steps and hidden views', async () => {
  load.mockResolvedValueOnce({
    1: summary(1, 'created'),
    2: summary(2, 'running'),
  });
  const query = createJobSummaries(lifecycle.signal, () => ({
    connection,
    projectPath: 'group/project',
    runs: [run(1, 'manual'), run(2)],
  }));
  await vi.advanceTimersByTimeAsync(0);
  focusManager.setFocused(false);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(batches()).toEqual([[1, 2]]);
  focusManager.setFocused(true);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(batches()).toEqual([[1, 2], [2]]);
  expect(query.data?.[1]?.jobs[0].status).toBe('created');
  expect(query.data?.[2]?.jobs[0].status).toBe('success');
});

it('rechecks incomplete or unversioned results slowly even while another run is active', async () => {
  const runs = observable.box([
    run(1),
    run(2),
    run(3, 'success', ''),
    run(4, 'running'),
  ]);
  load.mockResolvedValueOnce({ 1: summary(1), 3: summary(3), 4: summary(4) });
  const query = createJobSummaries(lifecycle.signal, () => ({
    connection,
    projectPath: 'group/project',
    runs: runs.get(),
  }));
  await vi.advanceTimersByTimeAsync(55_000);
  expect(batches().slice(1)).toEqual(Array.from({ length: 11 }, () => [4]));
  expect(query.data?.[2]).toBeUndefined();
  await vi.advanceTimersByTimeAsync(5_000);
  expect(batches().at(-1)).toEqual([2, 3, 4]);
  expect(query.data?.[2]).toEqual(summary(2));

  runInAction(() => runs.set([run(1), run(2), run(3, 'success', '')]));
  await vi.advanceTimersByTimeAsync(60_000);
  expect(batches().at(-1)).toEqual([3]);
});

it('backs off after a failed refresh without discarding other finished runs', async () => {
  const query = createJobSummaries(lifecycle.signal, () => ({
    connection,
    projectPath: 'group/project',
    runs: [run(1), run(2, 'running')],
  }));
  await vi.advanceTimersByTimeAsync(0);
  load.mockRejectedValueOnce(new Error('GitLab unavailable'));
  await vi.advanceTimersByTimeAsync(5_000);
  expect(query.data?.[1]).toEqual(summary(1));
  await vi.advanceTimersByTimeAsync(59_999);
  expect(batches()).toEqual([[1, 2], [2]]);
  await vi.advanceTimersByTimeAsync(1);
  expect(batches()).toEqual([[1, 2], [2], [2]]);
});

it('keeps a failed targeted refresh eligible for retry while showing its cached chain', async () => {
  const query = createJobSummaries(lifecycle.signal, () => ({
    connection,
    projectPath: 'group/project',
    runs: [run(1), run(2)],
  }));
  await vi.advanceTimersByTimeAsync(0);
  load.mockRejectedValueOnce(new Error('GitLab unavailable'));
  await expect(query.refetch(2)).rejects.toThrow('GitLab unavailable');
  expect(query.data?.[2]).toEqual(summary(2));
  await vi.advanceTimersByTimeAsync(60_000);
  expect(batches()).toEqual([[1, 2], [2], [2]]);
});

it('isolates summaries by project and credentials and ignores a late cancelled batch', async () => {
  const source = observable.box({
    connection: { ...connection, credentialsRevision: 'v1' },
    projectPath: 'group/project',
    runs: [run(1)],
  });
  const query = createJobSummaries(lifecycle.signal, () => source.get());
  await vi.advanceTimersByTimeAsync(0);

  const late = Promise.withResolvers<PipelineJobSummaries>();
  load.mockReturnValueOnce(late.promise);
  runInAction(() =>
    source.set({ ...source.get(), projectPath: 'another/project' }),
  );
  expect(query.data).toBeUndefined();
  runInAction(() =>
    source.set({
      ...source.get(),
      connection: { ...connection, credentialsRevision: 'v2' },
    }),
  );
  expect(load.mock.calls[1][3]?.aborted).toBe(true);
  await vi.advanceTimersByTimeAsync(0);
  late.resolve({ 1: summary(1, 'failed') });
  await vi.advanceTimersByTimeAsync(0);
  runInAction(() => source.set({ ...source.get(), runs: [run(1), run(2)] }));
  await vi.advanceTimersByTimeAsync(0);
  expect(batches()).toEqual([[1], [1], [1], [2]]);
  expect(query.data?.[1]).toEqual(summary(1));
});
