import { describe, expect, it, vi } from 'vitest';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import { fetchCachedProject } from '@/shared/api/gitlab/queries/projects/cache';
import { openGitLabLink } from './open-gitlab-link';

vi.mock('@/shared/api/gitlab/queries/projects/cache', () => ({
  fetchCachedProject: vi.fn(),
}));

describe('openGitLabLink', () => {
  it('opens the project MR list on the matching account with its filters', async () => {
    const connection = {
      id: 'corp',
      gitlabUrl: 'https://gitlab.example.com',
      gitToken: 'fixture',
    };
    const open = vi.fn();
    const beforeNavigate = vi.fn();
    const signal = new AbortController().signal;
    const workspace = {
      stores: { settings: { activeId: null, connections: [connection] } },
      navigation: { mergeRequests: { rememberReviewPosition: vi.fn() } },
      routes: { mergeRequests: { open } },
    } as unknown as Workspace;
    vi.mocked(fetchCachedProject).mockResolvedValue({ id: 31 } as Awaited<
      ReturnType<typeof fetchCachedProject>
    >);

    await openGitLabLink(
      workspace,
      `${connection.gitlabUrl}/team/sub/project/-/merge_requests?state=opened&assignee_username%5B%5D=alice&author_username=bob&search=fix+menu&reviewer_username=carol&source_branch=fix%2Fui&target_branch=main&label_name[]=frontend&label_name[]=bug&milestone_title=v1&wip=no&sort=created_asc`,
      signal,
      beforeNavigate,
    );

    expect(fetchCachedProject).toHaveBeenCalledWith(
      connection,
      'team/sub/project',
      expect.any(AbortSignal),
    );
    expect(beforeNavigate).toHaveBeenCalledOnce();
    expect(open).toHaveBeenCalledWith(
      { projectId: '31' },
      {
        mergeQuery: false,
        query: {
          account: 'corp',
          state: 'opened',
          q: 'fix menu',
          author: 'bob',
          assignee: 'alice',
          reviewer: 'carol',
          source_branch: 'fix/ui',
          target_branch: 'main',
          labels: 'frontend,bug',
          milestone: 'v1',
          draft: 'false',
          order_by: 'created_at',
          sort: 'asc',
        },
      },
    );
  });

  it.each([
    { path: '/-/pipelines', pipeline: null },
    { path: '/-/pipelines/987', pipeline: '987' },
  ])(
    'opens $path on the matching GitLab account',
    async ({ path, pipeline }) => {
      const connection = {
        id: 'corp',
        gitlabUrl: 'https://gitlab.corp.mail.ru',
        gitToken: 'fixture',
      };
      const projectPath = 'oneui/frontend/observability';
      const open = vi.fn();
      const workspace = {
        stores: { settings: { activeId: null, connections: [connection] } },
        navigation: { mergeRequests: { rememberReviewPosition: vi.fn() } },
        routes: { pipelines: { open } },
      } as unknown as Workspace;
      vi.mocked(fetchCachedProject).mockResolvedValue({ id: 31 } as Awaited<
        ReturnType<typeof fetchCachedProject>
      >);

      await openGitLabLink(
        workspace,
        `${connection.gitlabUrl}/${projectPath}${path}`,
        new AbortController().signal,
      );

      expect(fetchCachedProject).toHaveBeenCalledWith(
        connection,
        projectPath,
        expect.any(AbortSignal),
      );
      expect(open).toHaveBeenCalledWith(
        { projectId: '31' },
        { mergeQuery: false, query: { account: 'corp', pipeline } },
      );
    },
  );

  it('opens the commit details in the repository on the matching GitLab account', async () => {
    const connection = {
      id: 'corp',
      gitlabUrl: 'https://gitlab.corp.mail.ru',
      gitToken: 'fixture',
    };
    const projectPath = 'oneui/frontend/microfrontends/global-search';
    const sha = '6cbd28c87b097daaf3653f776d7ffe77d4a8628a';
    const open = vi.fn();
    const beforeNavigate = vi.fn();
    const signal = new AbortController().signal;
    const workspace = {
      stores: {
        settings: {
          activeId: 'personal',
          connections: [
            { id: 'personal', gitlabUrl: 'https://gitlab.com' },
            connection,
          ],
        },
      },
      navigation: { mergeRequests: { rememberReviewPosition: vi.fn() } },
      routes: { projectResource: { open } },
    } as unknown as Workspace;
    vi.mocked(fetchCachedProject).mockResolvedValue({ id: 31 } as Awaited<
      ReturnType<typeof fetchCachedProject>
    >);

    await openGitLabLink(
      workspace,
      `${connection.gitlabUrl}/${projectPath}/-/commit/${sha}`,
      signal,
      beforeNavigate,
    );

    expect(fetchCachedProject).toHaveBeenCalledWith(
      connection,
      projectPath,
      expect.any(AbortSignal),
    );
    expect(beforeNavigate).toHaveBeenCalledOnce();
    expect(open).toHaveBeenCalledWith(
      { projectId: '31', resource: 'commit', value: sha },
      { mergeQuery: false, query: { account: 'corp' } },
    );
  });

  it('propagates cancellation to a pending project lookup without navigating', async () => {
    const connection = {
      id: 'corp',
      gitlabUrl: 'https://gitlab.example.com',
      gitToken: 'fixture',
    };
    const workspace = {
      stores: { settings: { activeId: null, connections: [connection] } },
    } as unknown as Workspace;
    const beforeNavigate = vi.fn();
    const controller = new AbortController();
    const lookup = vi.mocked(fetchCachedProject);
    lookup.mockReturnValueOnce(new Promise(() => {}));
    const opening = openGitLabLink(
      workspace,
      `${connection.gitlabUrl}/team/project`,
      controller.signal,
      beforeNavigate,
    );
    const request = lookup.mock.lastCall?.[2];
    expect(request?.aborted).toBe(false);
    controller.abort();
    await opening;
    expect(request?.aborted).toBe(true);
    expect(beforeNavigate).not.toHaveBeenCalled();
  });
});
