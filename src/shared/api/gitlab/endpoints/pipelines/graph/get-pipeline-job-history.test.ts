import { afterEach, describe, expect, it, vi } from 'vitest';
import { getPipelineJobHistory } from './get-pipeline-job-history';
import type { GraphJobNode } from './graphql';

const connection = {
  id: 'test',
  gitlabUrl: 'https://gitlab.test',
  gitToken: 'fixture',
};
const row = (id: number, retried = false): GraphJobNode => ({
  id: `gid://gitlab/Ci::Build/${id}`,
  name: 'verify',
  kind: 'BUILD',
  status: retried ? 'FAILED' : 'SUCCESS',
  stage: { name: 'test' },
  webPath: `/group/project/-/jobs/${id}`,
  retried,
});
const page = (nodes: GraphJobNode[], endCursor: string | null = null) =>
  Response.json({
    data: {
      project: {
        pipeline: {
          jobs: {
            nodes,
            pageInfo: { endCursor, hasNextPage: Boolean(endCursor) },
          },
        },
      },
    },
  });

describe('getPipelineJobHistory', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('loads all attempts in server order and keeps older attempts read-only', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(page([row(9), row(8, true)], 'next'))
      .mockResolvedValueOnce(
        page([
          row(8, true),
          {
            ...row(7),
            id: 'gid://gitlab/Ci::Bridge/7',
            name: 'trigger child',
            kind: 'BRIDGE',
          },
        ]),
      );
    vi.stubGlobal('fetch', fetch);

    const signal = new AbortController().signal;
    const result = await getPipelineJobHistory(
      connection,
      'group/project',
      14,
      signal,
    );
    expect(result.map(({ id }) => id)).toEqual([9, 8, 7]);
    expect(result[0]).toMatchObject({ status: 'success', retried: false });
    expect(result[1]).toMatchObject({
      status: 'failed',
      retried: true,
      action: null,
      web_url: 'https://gitlab.test/group/project/-/jobs/8',
    });
    expect(result[2]?.kind).toBe('trigger');

    const requests = fetch.mock.calls.map(([, init]) => {
      expect(init?.signal).toBe(signal);
      return JSON.parse(String(init?.body));
    });
    expect(requests[0].query).toContain('PipelineJobHistory');
    expect(requests[0].query).not.toContain('retried:');
    expect(requests[0].variables).toEqual({
      id: 'gid://gitlab/Ci::Pipeline/14',
      path: 'group/project',
      after: null,
    });
    expect(requests[1].variables.after).toEqual('next');
  });

  it('does not present incomplete history after abort', async () => {
    const controller = new AbortController();
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockImplementation(async () => {
        controller.abort();
        return page([row(9)], 'next');
      });
    vi.stubGlobal('fetch', fetch);
    await expect(
      getPipelineJobHistory(connection, 'group/project', 14, controller.signal),
    ).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('finds previous attempts through REST when GitLab has an older GraphQL schema', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        Response.json({ errors: [{ message: 'Unknown field' }] }),
      )
      .mockResolvedValueOnce(
        Response.json([
          { id: 9, name: 'verify', stage: 'test', status: 'success' },
          { id: 8, name: 'verify', stage: 'build', status: 'success' },
          { id: 7, name: 'verify', stage: 'test', status: 'failed' },
        ]),
      );
    vi.stubGlobal('fetch', fetch);

    const jobs = await getPipelineJobHistory(connection, 'group/project', 14);
    const request = new URL(
      String(fetch.mock.calls[1]?.[0]),
      'https://app.test',
    );
    expect(request.pathname).toMatch(
      /\/projects\/group%2Fproject\/pipelines\/14\/jobs$/,
    );
    expect(request.searchParams.get('include_retried')).toBe('true');
    expect(jobs.filter((job) => job.retried)).toEqual([
      {
        id: 7,
        name: 'verify',
        stage: 'test',
        status: 'failed',
        retried: true,
        action: null,
      },
    ]);
  });
});
