import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { gitlabFetch, gitlabGraphql } from '../../client';
import { getDeploymentHistory } from './history';
import type { DeploymentHistoryParams } from './history-graphql';

vi.mock('../../client', async (original) => ({
  ...(await original<typeof import('../../client')>()),
  gitlabGraphql: vi.fn(),
  gitlabFetch: vi.fn(),
}));

const connection = { gitlabUrl: 'https://gitlab.example' } as GitLabConnection;
const params: DeploymentHistoryParams = {
  projectId: 7,
  projectPath: 'group/project',
  environmentId: 42,
  environmentName: 'feature/test',
  orderBy: 'created',
  direction: 'desc',
  page: 1,
};
const signal = new AbortController().signal;

beforeEach(() => vi.resetAllMocks());

describe('deployment history', () => {
  it('uses GitLab deployment IIDs, job/pipeline links, and the latest deployment marker', async () => {
    vi.mocked(gitlabGraphql).mockResolvedValue({
      project: {
        environment: {
          id: 'gid://gitlab/Environment/42',
          lastDeployment: {
            id: 'gid://gitlab/Deployment/8',
            job: { name: 'deploy' },
          },
          deployments: {
            pageInfo: { hasNextPage: true, endCursor: 'cursor-2' },
            nodes: [
              {
                id: 'gid://gitlab/Deployment/8',
                iid: 3,
                status: 'SUCCESS',
                triggerer: {
                  id: 'gid://gitlab/User/2',
                  name: 'User',
                  username: 'user',
                },
                commit: {
                  id: '12345678abcd',
                  shortId: '12345678',
                  message: 'Title\n\nbody',
                },
                job: {
                  id: 'gid://gitlab/Ci::Build/9',
                  name: 'deploy',
                  retryPath: '/group/project/-/jobs/9/retry',
                  pipeline: {
                    id: 'gid://gitlab/Ci::Pipeline/10',
                    path: '/group/project/-/pipelines/10',
                    jobs: {
                      nodes: [
                        {
                          id: 'gid://gitlab/Ci::Build/11',
                          name: 'deploy-extra',
                          webPath: '/group/project/-/jobs/11',
                          playable: true,
                        },
                      ],
                    },
                  },
                },
              },
            ],
          },
        },
      },
    });
    const result = await getDeploymentHistory(connection, params, signal);
    expect(result).toMatchObject({
      nextCursor: 'cursor-2',
      hasNextPage: true,
      items: [
        {
          id: 8,
          iid: 3,
          is_last: true,
          status: 'success',
          sha: '12345678abcd',
          user: { username: 'user' },
          commit: { title: 'Title' },
          deployable: {
            id: 9,
            retry_path: '/group/project/-/jobs/9/retry',
            pipeline: { id: 10 },
          },
          manual_actions: [
            { id: 11, play_path: '/group/project/-/jobs/11/play' },
          ],
        },
      ],
    });
    expect(gitlabGraphql).toHaveBeenCalledWith(
      connection,
      expect.any(String),
      expect.objectContaining({
        name: 'feature/test',
        orderBy: { createdAt: 'DESC' },
      }),
      signal,
    );
    expect(gitlabFetch).not.toHaveBeenCalled();
  });

  it('sorts finished deployments across statuses when their GraphQL fields are unavailable', async () => {
    vi.mocked(gitlabGraphql).mockRejectedValue(new Error('Unsupported'));
    const finished = (id: number, date: string, environment = 42) => ({
      id,
      finished_at: date,
      environment: { id: environment },
    });
    vi.mocked(gitlabFetch).mockImplementation(async (_connection, path) => {
      const url = new URL(path, 'https://gitlab.example');
      const status = url.searchParams.get('status');
      expect(url.searchParams.get('order_by')).toBe('finished_at');
      return Response.json(
        status === 'success'
          ? [finished(8, '2026-12-01T13:00Z')]
          : status === 'failed'
            ? [
                finished(11, '2026-12-02T13:00Z'),
                finished(12, '2026-12-03T13:00Z', 999),
              ]
            : [],
        { headers: { 'X-Next-Page': '' } },
      );
    });
    const result = await getDeploymentHistory(
      connection,
      { ...params, orderBy: 'finished' },
      signal,
    );
    expect(result.items.map(({ id }) => id)).toEqual([11, 8]);
    expect(result.hasNextPage).toBe(false);
  });
});
