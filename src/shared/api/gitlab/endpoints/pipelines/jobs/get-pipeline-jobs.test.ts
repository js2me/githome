import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GitLabJobDC } from '../../../data-contracts';
import { getPipelineJobs } from './get-pipeline-jobs';

const connection = {
  id: 'test',
  gitlabUrl: 'https://gitlab.test',
  gitToken: 'fixture',
};
const fetchMock = vi.fn<typeof fetch>();
const restJobs = vi.fn<typeof fetch>();
const restTriggers = vi.fn<typeof fetch>();
const makeJobs = (start: number, length: number) =>
  Array.from({ length }, (_, i) => ({
    id: start + i,
    stage: 'verify',
    status: 'success',
    name: `build-${start + i}`,
  }));
const page = (jobs: GitLabJobDC[], headers?: Record<string, string>) =>
  new Response(JSON.stringify(jobs), { headers });
const paths = () =>
  fetchMock.mock.calls.map(
    ([input]) => new URL(String(input), 'https://app.test'),
  );

describe('getPipelineJobs', () => {
  beforeEach(() => {
    restJobs.mockReset();
    restTriggers.mockReset().mockImplementation(async () => page([]));
    fetchMock
      .mockReset()
      .mockImplementation((input, init) =>
        String(input).includes('/jobs?')
          ? restJobs(input, init)
          : restTriggers(input, init),
      );
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('loads all jobs in API order and excludes retried jobs from every page', async () => {
    restJobs
      .mockResolvedValueOnce(
        page(makeJobs(1, 100), { 'X-Page': '1', 'X-Next-Page': '2' }),
      )
      .mockResolvedValueOnce(
        page(makeJobs(100, 39), { 'X-Page': '2', 'X-Next-Page': '' }),
      );
    const controller = new AbortController();
    const jobs = await getPipelineJobs(connection, 20, 40, controller.signal);
    expect(jobs.map((job) => job.id)).toEqual(
      makeJobs(1, 138).map((job) => job.id),
    );
    const jobPaths = paths().filter((url) => url.pathname.endsWith('/jobs'));
    expect(jobPaths.map((url) => url.searchParams.get('page'))).toEqual([
      '1',
      '2',
    ]);
    for (const url of jobPaths) {
      expect(url.pathname).toMatch(/\/projects\/20\/pipelines\/40\/jobs$/);
      expect(url.searchParams.get('include_retried')).toBe('false');
      expect(url.searchParams.get('per_page')).toBe('100');
    }
    expect(
      fetchMock.mock.calls.every(
        ([, init]) => init?.signal === controller.signal,
      ),
    ).toBe(true);
  });

  it('loads trigger jobs and downstream pipelines from every bridge page', async () => {
    restJobs.mockResolvedValueOnce(page(makeJobs(1, 1)));
    const downstream = {
      id: 100,
      project_id: 3,
      ref: 'main',
      sha: 'abcdef',
      status: 'manual',
      source: 'parent_pipeline',
      web_url: 'https://gitlab.test/group/project/-/pipelines/100',
    };
    restTriggers
      .mockResolvedValueOnce(
        page(
          [
            {
              id: 3,
              name: 'deploy:downstream',
              status: 'success',
              stage: 'deploy',
              downstream_pipeline: downstream,
            },
          ],
          { 'X-Next-Page': '2' },
        ),
      )
      .mockResolvedValueOnce(
        page([
          {
            id: 2,
            name: 'deploy:manual',
            status: 'manual',
            stage: 'deploy',
            downstream_pipeline: null,
          },
        ]),
      );
    const result = await getPipelineJobs(connection, 1, 2);
    expect(result).toEqual([
      ...makeJobs(1, 1),
      expect.objectContaining({
        id: 3,
        kind: 'trigger',
        downstream_pipeline: downstream,
      }),
      expect.objectContaining({
        id: 2,
        kind: 'trigger',
        downstream_pipeline: null,
      }),
    ]);
    const pathsToBridges = paths().filter((url) =>
      url.pathname.endsWith('/bridges'),
    );
    expect(pathsToBridges.map((url) => url.searchParams.get('page'))).toEqual([
      '1',
      '2',
    ]);
  });

  it('supports GitLab instances exposing only the replacement trigger route', async () => {
    restJobs.mockResolvedValueOnce(page(makeJobs(1, 1)));
    restTriggers
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(page(makeJobs(1, 1)));
    expect(await getPipelineJobs(connection, 1, 2)).toEqual([
      expect.objectContaining({ id: 1, kind: 'trigger' }),
    ]);
    expect(paths().map((url) => url.pathname.split('/').at(-1))).toEqual([
      'jobs',
      'bridges',
      'trigger_jobs',
    ]);
  });

  it('continues after full pages when pagination headers are hidden', async () => {
    restJobs
      .mockResolvedValueOnce(page(makeJobs(1, 100)))
      .mockResolvedValueOnce(page(makeJobs(101, 100)))
      .mockResolvedValueOnce(page([]));
    expect(await getPipelineJobs(connection, 1, 2)).toHaveLength(200);
    expect(restJobs).toHaveBeenCalledTimes(3);
  });

  it('follows Link and total-page headers on shorter server pages', async () => {
    restJobs
      .mockResolvedValueOnce(
        page(makeJobs(1, 2), { Link: '</api/v4/jobs?page=2>; rel="next"' }),
      )
      .mockResolvedValueOnce(page(makeJobs(3, 2), { 'X-Total-Pages': '3' }))
      .mockResolvedValueOnce(page(makeJobs(5, 1), { 'X-Total-Pages': '3' }));
    expect(await getPipelineJobs(connection, 1, 2)).toHaveLength(5);
  });

  it('rejects repeated data, skipped pages and mismatched current page headers', async () => {
    restJobs
      .mockResolvedValueOnce(page(makeJobs(1, 100)))
      .mockResolvedValueOnce(page(makeJobs(1, 100)));
    await expect(getPipelineJobs(connection, 1, 2)).rejects.toThrow(
      'GitLab returned a duplicate page',
    );
    const invalid: Record<string, string>[] = [
      { 'X-Next-Page': '3' },
      { 'X-Page': '2' },
      { Link: '</jobs?page=1>; rel="next"' },
    ];
    for (const headers of invalid) {
      restJobs.mockResolvedValueOnce(page(makeJobs(1, 2), headers));
      await expect(getPipelineJobs(connection, 1, 2)).rejects.toThrow();
    }
  });

  it('does not publish a partial list or start further requests after abort', async () => {
    const controller = new AbortController();
    restJobs.mockImplementationOnce(async () => {
      controller.abort();
      return page(makeJobs(1, 100), { 'X-Next-Page': '2' });
    });
    await expect(
      getPipelineJobs(connection, 1, 2, controller.signal),
    ).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
