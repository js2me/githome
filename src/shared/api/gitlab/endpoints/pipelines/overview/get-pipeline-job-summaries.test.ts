import { afterEach, expect, it, vi } from 'vitest';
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

afterEach(() => vi.unstubAllGlobals());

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
