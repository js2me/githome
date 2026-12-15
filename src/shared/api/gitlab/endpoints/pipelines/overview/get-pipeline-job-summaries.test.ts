import { Capacitor } from '@capacitor/core';
import { focusManager } from '@tanstack/query-core';
import { afterEach, expect, it, vi } from 'vitest';
import { gitlabFetch, gitlabGraphql } from '../../../client';
import { getPipelineJobSummaries } from './get-pipeline-job-summaries';

const connection = {
  id: 'test',
  gitlabUrl: 'https://gitlab.test',
  gitToken: 'fixture',
};

const projectPage = (project: object) => Response.json({ data: { project } });
const jobPage = (id: number, endCursor: string | null = null) => ({
  jobs: {
    nodes: [
      {
        id: `gid://gitlab/Ci::Build/${id}`,
        status: 'SUCCESS',
        name: `job-${id}`,
        startedAt: '2026-12-11T08:00:00Z',
        finishedAt: '2026-12-11T08:01:00Z',
        stage: { name: 'test' },
      },
    ],
    pageInfo: { hasNextPage: endCursor !== null, endCursor },
  },
});
const stagePage = (name: string, endCursor: string | null = null) => ({
  nodes: [{ name }],
  pageInfo: { hasNextPage: endCursor !== null, endCursor },
});

afterEach(() => {
  focusManager.setFocused(undefined);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('publishes each run as soon as both its jobs and stages are complete', async () => {
  const last = Promise.withResolvers<Response>();
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(
      projectPage({
        run0: { ...jobPage(1), stages: stagePage('test') },
        run1: { ...jobPage(2, 'jobs'), stages: stagePage('test') },
        run2: { ...jobPage(3), stages: stagePage('build', 'stages') },
        run3: null,
      }),
    )
    .mockReturnValueOnce(last.promise);
  vi.stubGlobal('fetch', fetch);
  const onProgress = vi.fn();
  const result = getPipelineJobSummaries(
    connection,
    'group/project',
    [10, 20, 30, 40],
    undefined,
    onProgress,
  );

  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(onProgress).toHaveBeenCalledOnce();
  expect(Object.keys(onProgress.mock.calls[0][0])).toEqual(['10', '40']);
  expect(onProgress.mock.calls[0][0][10].jobs[0].id).toBe(1);
  expect(onProgress.mock.calls[0][0][40]).toBeUndefined();

  last.resolve(
    projectPage({ run0: jobPage(4), run1: { stages: stagePage('test') } }),
  );
  const data = await result;
  expect(onProgress).toHaveBeenCalledTimes(2);
  expect(onProgress).toHaveBeenLastCalledWith({ 20: data[20], 30: data[30] });
  expect(data[20]?.jobs.map((job) => job.id)).toEqual([2, 4]);
  expect(data[30]?.stageOrder).toEqual(['build', 'test']);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('does not publish a response that arrives after cancellation', async () => {
  const late = Promise.withResolvers<Response>();
  vi.stubGlobal('fetch', () => late.promise);
  const controller = new AbortController();
  const onProgress = vi.fn();
  const result = getPipelineJobSummaries(
    connection,
    'group/project',
    [7],
    controller.signal,
    onProgress,
  );
  controller.abort();
  late.resolve(projectPage({ run0: jobPage(1) }));
  await expect(result).rejects.toBe(controller.signal.reason);
  expect(onProgress).not.toHaveBeenCalled();
});

it('batches runs and continues only paginated jobs by their own pipeline ID', async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(
      projectPage({
        run0: null,
        run1: {
          ...jobPage(1, 'next'),
          stages: stagePage('test', 'next-stage'),
        },
      }),
    )
    .mockResolvedValueOnce(
      projectPage({
        run0: {
          ...jobPage(2),
          stages: stagePage('build', 'next-stage-2'),
        },
      }),
    )
    .mockResolvedValueOnce(
      projectPage({ run0: { stages: stagePage('deploy') } }),
    )
    .mockResolvedValueOnce(projectPage({ run0: jobPage(3) }));
  vi.stubGlobal('fetch', fetch);
  const signal = new AbortController().signal;

  await expect(
    getPipelineJobSummaries(
      connection,
      'group/project',
      [7, 8, 9, 10, 12],
      signal,
    ),
  ).resolves.toEqual({
    8: {
      stageOrder: ['test', 'build', 'deploy'],
      jobs: [
        {
          id: 1,
          status: 'success',
          name: 'job-1',
          startedAt: '2026-12-11T08:00:00Z',
          finishedAt: '2026-12-11T08:01:00Z',
          stage: 'test',
        },
        {
          id: 2,
          status: 'success',
          name: 'job-2',
          startedAt: '2026-12-11T08:00:00Z',
          finishedAt: '2026-12-11T08:01:00Z',
          stage: 'test',
        },
      ],
    },
    12: {
      stageOrder: [],
      jobs: [
        {
          id: 3,
          status: 'success',
          name: 'job-3',
          startedAt: '2026-12-11T08:00:00Z',
          finishedAt: '2026-12-11T08:01:00Z',
          stage: 'test',
        },
      ],
    },
  });

  const requests = fetch.mock.calls.map(([, init]) => {
    expect(init?.signal).toBe(signal);
    return JSON.parse(String(init?.body));
  });
  expect(requests).toHaveLength(4);
  expect(requests[0].query).toContain('retried: false');
  expect(requests[0].query).toContain('stage { name }');
  expect(requests[0].query).toContain('name startedAt finishedAt');
  expect(requests[0].variables).toHaveProperty(
    'run3',
    'gid://gitlab/Ci::Pipeline/10',
  );
  expect(requests[1].variables).toEqual({
    path: 'group/project',
    run0: 'gid://gitlab/Ci::Pipeline/8',
    after0: 'next',
    stagesAfter0: 'next-stage',
  });
  expect(requests[2].query).not.toContain('jobs(');
  expect(requests[2].variables).toEqual({
    path: 'group/project',
    run0: 'gid://gitlab/Ci::Pipeline/8',
    stagesAfter0: 'next-stage-2',
  });
  expect(requests[3].variables).toHaveProperty(
    'run0',
    'gid://gitlab/Ci::Pipeline/12',
  );
});

it('pauses Android pagination at the current cursor and resumes without rereading earlier pages', async () => {
  vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockImplementationOnce(async () => {
      focusManager.setFocused(false);
      return projectPage({ run0: jobPage(1, 'next') });
    })
    .mockResolvedValueOnce(projectPage({ run0: jobPage(2) }));
  vi.stubGlobal('fetch', fetch);

  const result = getPipelineJobSummaries(connection, 'group/project', [7]);
  await vi.waitFor(() => expect(focusManager.hasListeners()).toBe(true));
  expect(fetch).toHaveBeenCalledOnce();
  focusManager.setFocused(true);
  expect((await result)[7]?.jobs.map((job) => job.id)).toEqual([1, 2]);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(
    JSON.parse(String(fetch.mock.calls[1][1]?.body)).variables.after0,
  ).toBe('next');
});

it('drops suspended Android reads on cancellation and leaves writes alone', async () => {
  vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockImplementation(async () => projectPage({}));
  vi.stubGlobal('fetch', fetch);
  focusManager.setFocused(false);

  const controller = new AbortController();
  const reads = [
    getPipelineJobSummaries(
      connection,
      'group/project',
      [7],
      controller.signal,
    ),
    gitlabFetch(connection, '/projects/1/pipelines', controller.signal),
  ];
  expect(fetch).not.toHaveBeenCalled();
  await gitlabGraphql(connection, 'mutation Play { play }');
  await gitlabFetch(connection, '/projects/1/pipeline', undefined, {
    method: 'POST',
  });
  expect(fetch).toHaveBeenCalledTimes(2);

  controller.abort();
  for (const read of reads)
    await expect(read).rejects.toBe(controller.signal.reason);
  focusManager.setFocused(true);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(focusManager.hasListeners()).toBe(false);
});
