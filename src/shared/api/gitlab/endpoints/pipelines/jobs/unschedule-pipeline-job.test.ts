import { afterEach, describe, expect, it, vi } from 'vitest';
import { unschedulePipelineJob } from './unschedule-pipeline-job';

const connection = {
  id: 'fixture',
  gitToken: 'test',
  gitlabUrl: 'https://gitlab.test',
};

describe('unschedulePipelineJob', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('uses the GitLab jobUnschedule mutation for the selected build', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      Response.json({
        data: {
          jobUnschedule: {
            job: { id: 'gid://gitlab/Ci::Build/17' },
            errors: [],
          },
        },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { signal } = new AbortController();

    await unschedulePipelineJob(connection, 17, signal);

    const [url, options] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/graphql$/);
    expect(options?.signal).toBe(signal);
    expect(JSON.parse(String(options?.body))).toMatchObject({
      query: expect.stringContaining('jobUnschedule(input: { id: $id })'),
      variables: { id: 'gid://gitlab/Ci::Build/17' },
    });
  });

  it('surfaces the actual error returned by GitLab', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValueOnce(
        Response.json({
          data: { jobUnschedule: { job: null, errors: ['Access denied'] } },
        }),
      ),
    );

    await expect(unschedulePipelineJob(connection, 17)).rejects.toThrow(
      'Access denied',
    );
  });
});
