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
        finishedAt: '2026-12-10T12:00:00Z',
      },
    ],
    pageInfo: { hasNextPage: endCursor !== null, endCursor },
  },
});

afterEach(() => vi.unstubAllGlobals());

it('batches runs and continues only paginated jobs by their own pipeline ID', async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(
      projectPage({ run0: null, run1: jobPage(1, 'next') }),
    )
    .mockResolvedValueOnce(projectPage({ run0: jobPage(2) }))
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
    8: [
      {
        id: 1,
        status: 'success',
        name: 'job-1',
        finishedAt: '2026-12-10T12:00:00Z',
      },
      {
        id: 2,
        status: 'success',
        name: 'job-2',
        finishedAt: '2026-12-10T12:00:00Z',
      },
    ],
    12: [
      {
        id: 3,
        status: 'success',
        name: 'job-3',
        finishedAt: '2026-12-10T12:00:00Z',
      },
    ],
  });

  const requests = fetch.mock.calls.map(([, init]) => {
    expect(init?.signal).toBe(signal);
    return JSON.parse(String(init?.body));
  });
  expect(requests).toHaveLength(3);
  expect(requests[0].query).toContain('retried: false');
  expect(requests[0].variables).toHaveProperty(
    'run3',
    'gid://gitlab/Ci::Pipeline/10',
  );
  expect(requests[1].variables).toEqual({
    path: 'group/project',
    run0: 'gid://gitlab/Ci::Pipeline/8',
    after0: 'next',
  });
  expect(requests[2].variables).toHaveProperty(
    'run0',
    'gid://gitlab/Ci::Pipeline/12',
  );
});
