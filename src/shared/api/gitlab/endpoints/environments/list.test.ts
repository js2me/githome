import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import {
  fetchGitlabJson,
  fetchGitlabWebResponse,
  gitlabGraphql,
} from '../../client';
import { fetchPaginatedItems } from '../../fetch-paginated-items';
import { getEnvironmentList } from './list';
import { environmentJobId } from './paths';
import type { EnvironmentListParams } from './types';

vi.mock('../../client', () => ({
  fetchGitlabWebResponse: vi.fn(),
  fetchGitlabJson: vi.fn(),
  gitlabGraphql: vi.fn(),
}));
vi.mock('../../fetch-paginated-items', () => ({
  fetchPaginatedItems: vi.fn(),
}));

const url = 'https://gitlab.example';
const connection = { gitlabUrl: url } as GitLabConnection;
const signal = new AbortController().signal;
const params: EnvironmentListParams = {
  projectId: 77,
  projectPath: 'group/nested/project',
  scope: 'active',
  page: 1,
  folder: '',
  search: '',
  canManage: true,
};
const dev = { id: 5, name: 'dev', state: 'available' };
const group = {
  id: 6,
  name: 'feature/preview',
  environment_type: 'feature',
  state: 'available',
};

beforeEach(() => vi.resetAllMocks());

describe('project environments', () => {
  it('keeps native groups, counts, pagination and deployment metadata', async () => {
    vi.mocked(fetchGitlabWebResponse).mockResolvedValue(
      Response.json(
        {
          environments: [
            { name: 'feature', size: 12, latest: group },
            {
              name: 'dev',
              size: 1,
              latest: { ...dev, last_deployment: { id: 1, status: 'success' } },
            },
          ],
          active_count: 13,
          stopped_count: 2,
          can_stop_stale_environments: true,
          review_app: { can_setup_review_app: true, has_review_app: false },
        },
        { headers: { 'X-Next-Page': '2' } },
      ),
    );

    expect(await getEnvironmentList(connection, params, signal)).toEqual({
      items: [
        { kind: 'folder', name: 'feature', size: 12 },
        {
          kind: 'environment',
          value: { ...dev, last_deployment: { id: 1, status: 'success' } },
        },
      ],
      active: 13,
      stopped: 2,
      hasNextPage: true,
      canClean: true,
      canEnableReview: true,
    });
    expect(fetchGitlabWebResponse).toHaveBeenCalledWith(
      connection,
      '/group/nested/project/-/environments.json',
      expect.objectContaining({
        query: expect.objectContaining({ nested: true, scope: 'active' }),
      }),
    );
    expect(fetchPaginatedItems).not.toHaveBeenCalled();
  });

  it('falls back to API data when the web endpoint requires a session', async () => {
    vi.mocked(fetchGitlabWebResponse).mockRejectedValue(
      new Error('Requires a web session'),
    );
    vi.mocked(fetchPaginatedItems).mockResolvedValue([
      dev,
      group,
      { id: 7, name: 'old', state: 'stopped' },
    ]);
    vi.mocked(fetchGitlabJson)
      .mockResolvedValueOnce([
        {
          id: 2,
          status: 'created',
          deployable: {
            id: 123,
            name: 'deploy',
            status: 'manual',
            pipeline: { id: 38 },
          },
        },
      ])
      .mockResolvedValueOnce([{ id: 1, status: 'success' }]);
    vi.mocked(gitlabGraphql).mockResolvedValue({
      project: {
        environment: { userPermissions: { stopEnvironment: true } },
        pipeline: {
          job: { id: 'gid://gitlab/Ci::Build/123', canPlayJob: true },
        },
      },
    });
    const result = await getEnvironmentList(connection, params, signal);
    expect(result).toMatchObject({
      active: 2,
      stopped: 1,
      items: [
        { kind: 'folder', name: 'feature', size: 1 },
        {
          kind: 'environment',
          value: {
            can_stop: true,
            upcoming_deployment: { id: 2, status: 'created' },
            last_deployment: {
              id: 1,
              is_last: true,
              manual_actions: [{ id: 123 }],
            },
          },
        },
      ],
    });
  });

  it('only uses deployment actions belonging to the configured project', () => {
    expect(
      environmentJobId(
        url,
        params.projectPath,
        'retry',
        '/group/nested/project/-/jobs/12/retry',
      ),
    ).toBe(12);
    expect(
      environmentJobId(
        url,
        params.projectPath,
        'play',
        '/group/nested/project/-/jobs/12/retry',
      ),
    ).toBeUndefined();
    expect(
      environmentJobId(
        url,
        params.projectPath,
        'retry',
        '/group/nested/other/-/jobs/12/retry',
      ),
    ).toBeUndefined();
    expect(
      environmentJobId(
        url,
        params.projectPath,
        'retry',
        'https://another.example/group/nested/project/-/jobs/12/retry',
      ),
    ).toBeUndefined();
  });
});
