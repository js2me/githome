import { afterEach, describe, expect, it, vi } from 'vitest';
import { getPipelineGraphMetadata } from './get-pipeline-graph-metadata';
import type { GraphPage, JobNeedsPage } from './graphql';

const connection = {
  id: 'test',
  gitlabUrl: 'https://gitlab.test/gitlab',
  gitToken: 'fixture',
};

const relation = (id: number, fullPath: string, projectId: number) => ({
  id: `gid://gitlab/Ci::Pipeline/${id}`,
  path: `/gitlab/${fullPath}/-/pipelines/${id}`,
  name: null,
  status: 'MANUAL',
  sha: 'abcdef',
  ref: 'main',
  source: 'parent_pipeline',
  cancelable: true,
  userPermissions: { cancelPipeline: true },
  project: { id: `gid://gitlab/Project/${projectId}`, fullPath },
});

const connectionPage = <T>(nodes: T[], endCursor: string | null = null) => ({
  nodes,
  pageInfo: { hasNextPage: endCursor !== null, endCursor },
});

const graphPage = (pipeline: NonNullable<GraphPage['project']>['pipeline']) =>
  Response.json({ data: { project: { pipeline } } satisfies GraphPage });

describe('getPipelineGraphMetadata', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('collects graph jobs, stages, needs and relationships across independent cursors', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const play = { icon: 'stop', method: 'post', path: '/jobs/101/play.json' };
    fetch
      .mockResolvedValueOnce(
        graphPage({
          stages: connectionPage(
            [
              {
                name: 'deploy',
                detailedStatus: {
                  action: { icon: 'play', path: '/stages/deploy/play_manual' },
                },
              },
            ],
            'stage-2',
          ),
          jobs: connectionPage(
            [
              {
                id: 'gid://gitlab/Ci::Bridge/101',
                name: 'deploy:downstream',
                kind: 'BRIDGE',
                status: 'SUCCESS',
                stage: { name: 'deploy' },
                schedulingType: 'dag',
                needs: connectionPage([{ name: 'build' }], 'needs-2'),
                detailedStatus: {
                  action: { ...play, confirmationMessage: 'Deploy now?' },
                },
                downstreamPipeline: relation(990, 'group/child', 99),
              },
            ],
            'job-2',
          ),
          manualJobs: connectionPage([], 'manual-2'),
          upstream: {
            ...relation(405, 'group/parent', 25),
            cancelable: false,
            retryable: true,
            userPermissions: { updatePipeline: true },
          },
          sourceJob: { name: 'generate' },
          totalJobs: 4,
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          data: {
            project: {
              pipeline: {
                job: {
                  needs: connectionPage([
                    { name: 'build' },
                    { name: 'verify' },
                  ]),
                },
              },
            },
          } satisfies JobNeedsPage,
        }),
      )
      .mockResolvedValueOnce(
        graphPage({
          manualJobs: connectionPage([{ id: 'gid://gitlab/Ci::Bridge/101' }]),
          stages: connectionPage([
            { name: 'test', detailedStatus: { action: null } },
          ]),
          jobs: connectionPage(
            [
              {
                id: 'gid://gitlab/GenericCommitStatus/7',
                name: 'external verification',
                kind: 'BUILD',
                status: 'SUCCESS',
                stage: { name: 'test' },
                detailedStatus: { action: null },
              },
            ],
            'job-3',
          ),
        }),
      )
      .mockResolvedValueOnce(
        graphPage({
          jobs: connectionPage([
            {
              id: 'gid://gitlab/Ci::Build/8',
              name: 'scheduled',
              kind: 'BUILD',
              status: 'SCHEDULED',
              stage: { name: 'deploy' },
              detailedStatus: {
                action: {
                  icon: 'time-out',
                  method: 'POST',
                  path: '/jobs/8/unschedule',
                },
              },
            },
          ]),
        }),
      );
    vi.stubGlobal('fetch', fetch);

    const signal = new AbortController().signal;
    const result = await getPipelineGraphMetadata(
      connection,
      'group/project',
      312,
      signal,
    );
    expect(result.stageOrder).toEqual(['deploy', 'test']);
    expect(result.stageActions).toEqual({ deploy: 'play', test: null });
    expect(result.totalJobs).toBe(4);
    expect(
      result.graphJobs.map((job) => [job.id, job.kind, job.status]),
    ).toEqual([
      [101, 'trigger', 'success'],
      [7, 'external', 'success'],
      [8, 'build', 'scheduled'],
    ]);
    expect(result.jobs[101]).toEqual({
      action: 'play',
      manual: true,
      manual_confirmation: 'Deploy now?',
      needs: ['build', 'verify'],
      scheduling_type: 'dag',
      downstream_pipeline: expect.objectContaining({
        id: 990,
        project_id: 99,
        project_path: 'group/child',
        status: 'manual',
        source: 'parent_pipeline',
        web_url: 'https://gitlab.test/gitlab/group/child/-/pipelines/990',
        job_name: 'deploy:downstream',
        action: 'cancel',
      }),
    });
    expect(result.graphJobs.map((job) => job.manual)).toEqual([
      true,
      false,
      false,
    ]);
    expect(result.jobs[7]?.action).toBeNull();
    expect(result.jobs[8]?.action).toBe('unschedule');
    expect(result.upstream).toEqual(
      expect.objectContaining({
        id: 405,
        project_path: 'group/parent',
        job_name: 'generate',
        action: 'retry',
      }),
    );

    const requests = fetch.mock.calls.map(([, init]) => {
      expect(init?.signal).toBe(signal);
      return JSON.parse(String(init?.body));
    });
    expect(requests[0].query).toContain('whenExecuted: ["manual"]');
    expect(requests[1].query).toContain('PipelineGraphJobNeeds');
    expect(requests[1].variables).toMatchObject({
      job: 'gid://gitlab/Ci::Bridge/101',
      after: 'needs-2',
    });
    expect(requests[2].variables).toMatchObject({
      jobsAfter: 'job-2',
      manualAfter: 'manual-2',
      stagesAfter: 'stage-2',
      firstPage: false,
    });
    expect(requests[3].variables).toMatchObject({
      jobsAfter: 'job-3',
      fetchStages: false,
    });
  });

  it('retries without the manual confirmation field on older GitLab schemas', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    fetch
      .mockResolvedValueOnce(
        Response.json({
          errors: [
            {
              message:
                "Field 'confirmationMessage' doesn't exist on type 'StatusAction'",
              extensions: {
                code: 'undefinedField',
                fieldName: 'confirmationMessage',
              },
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        graphPage({
          stages: connectionPage([{ name: 'test' }]),
        }),
      );
    vi.stubGlobal('fetch', fetch);
    const result = await getPipelineGraphMetadata(
      connection,
      'group/project',
      312,
    );
    expect(result.stageOrder).toEqual(['test']);
    const queries = fetch.mock.calls.map(
      ([, init]) => JSON.parse(String(init?.body)).query,
    );
    expect(queries[0]).toContain('confirmationMessage');
    expect(queries[1]).not.toContain('confirmationMessage');
  });

  it('fails instead of returning a partial graph on a repeated cursor', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    fetch.mockImplementation(async () =>
      graphPage({
        stages: connectionPage([{ name: 'test' }], 'repeated'),
      }),
    );
    vi.stubGlobal('fetch', fetch);
    await expect(
      getPipelineGraphMetadata(connection, 'group/project', 312),
    ).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
