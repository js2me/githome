import { afterEach, expect, it, vi } from 'vitest';
import { getPipelineStageSummary } from './get-pipeline-stage-summary';

const connection = {
  id: 'test',
  gitlabUrl: 'https://gitlab.test',
  gitToken: 'fixture',
};
const read = (signal?: AbortSignal) =>
  getPipelineStageSummary(connection, 'group/project', 42, signal);
const pageInfo = { hasNextPage: false, endCursor: null };

afterEach(() => vi.unstubAllGlobals());

it('uses the list job summary without another request when jobs are visible', async () => {
  const run0 = {
    stages: { nodes: [{ name: 'check' }], pageInfo },
    jobs: {
      nodes: [
        {
          id: 'gid://gitlab/Ci::Build/1',
          name: 'lint',
          status: 'RUNNING',
          stage: { name: 'check' },
        },
      ],
      pageInfo,
    },
  };
  const fetch = vi
    .fn()
    .mockResolvedValue(Response.json({ data: { project: { run0 } } }));
  vi.stubGlobal('fetch', fetch);
  await expect(read()).resolves.toMatchObject({
    stageOrder: ['check'],
    jobs: [{ name: 'lint', stage: 'check', status: 'running' }],
  });
  expect(fetch).toHaveBeenCalledTimes(1);
});

it.each([
  { errors: [{ message: 'Cannot query jobs' }] },
  { data: { project: { run0: { jobs: null } } } },
])(
  'falls back to stage statuses when job details are unavailable',
  async (response) => {
    const stages = {
      nodes: [
        { name: 'build', detailedStatus: { group: 'success-with-warnings' } },
      ],
      pageInfo,
    };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json(response))
      .mockResolvedValueOnce(
        Response.json({ data: { project: { pipeline: { stages } } } }),
      );
    vi.stubGlobal('fetch', fetch);
    await expect(read()).resolves.toEqual({
      stages: [{ name: 'build', status: 'success' }],
    });
    expect(JSON.parse(fetch.mock.calls[1][1].body).variables).toMatchObject({
      path: 'group/project',
      id: 'gid://gitlab/Ci::Pipeline/42',
    });
  },
);

it('does not retry a transport error as a stage request', async () => {
  const error = new TypeError('Failed to fetch');
  const fetch = vi.fn().mockRejectedValue(error);
  vi.stubGlobal('fetch', fetch);
  await expect(read()).rejects.toBe(error);
  expect(fetch).toHaveBeenCalledTimes(1);
});
