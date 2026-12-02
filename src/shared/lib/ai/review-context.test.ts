import { describe, expect, it } from 'vitest';
import { createAiReviewContext } from './review-context';

const head = 'a'.repeat(40);
const common = {
  revision: head,
  repository: 'team/project',
  number: 7,
  title: 'Separate HTTP clients',
  reviewUrl: 'https://example.com/team/project/-/merge_requests/7',
};

describe('AI review workspace', () => {
  it('uses the configured GitLab origin and exact displayed commit', () => {
    expect(
      createAiReviewContext({
        ...common,
        projectId: 42,
        baseRevision: 'b'.repeat(40),
        connection: {
          id: 'one',
          gitlabUrl: 'gitlab.example.com/git/',
          gitToken: 'forge-token',
          credentialsRevision: 'rotated',
        },
      }),
    ).toMatchObject({
      workspace: {
        repositoryUrl: 'https://gitlab.example.com/git/team/project.git',
        revision: head,
        fetchRef: 'refs/merge-requests/7/head',
        cacheScope: '["one","rotated"]',
        credentials: { username: 'oauth2', token: 'forge-token' },
      },
      baseRevision: 'b'.repeat(40),
      forge: { repository: 'team/project', projectId: 42, reviewNumber: 7 },
    });
  });

  it('uses the pull request ref for a GitHub fork and the source repo for a Bitbucket fork', () => {
    expect(
      createAiReviewContext({
        ...common,
        sourceRepository: 'fork/project',
        connection: { id: 'github', provider: 'github', gitToken: 'test' },
      })?.workspace,
    ).toMatchObject({
      repositoryUrl: 'https://github.com/team/project.git',
      fetchRef: 'refs/pull/7/head',
    });
    const bitbucket = createAiReviewContext({
      ...common,
      sourceRepository: 'fork/project',
      sourceBranch: 'feature/new',
      connection: {
        id: 'bitbucket',
        provider: 'bitbucket',
        gitToken: 'test',
        email: 'test@example.com',
        workspace: 'team',
      },
    });
    expect(bitbucket?.workspace).toMatchObject({
      repositoryUrl: 'https://bitbucket.org/fork/project.git',
      fetchRef: 'refs/heads/feature/new',
      credentials: { username: 'x-bitbucket-api-token-auth' },
    });
    expect(bitbucket?.forge).toMatchObject({
      repository: 'team/project',
      reviewNumber: 7,
    });
  });

  it('does not substitute another revision or allow repository paths to escape the server', () => {
    const connection = {
      id: 'github',
      provider: 'github' as const,
      gitToken: 'test',
    };
    expect(
      createAiReviewContext({ ...common, connection, revision: 'branch' }),
    ).toBeUndefined();
    expect(
      createAiReviewContext({ ...common, connection, repository: '../other' }),
    ).toBeUndefined();
    expect(
      createAiReviewContext({
        ...common,
        connection: {
          id: 'gitlab',
          gitlabUrl: 'http://gitlab.example.com',
          gitToken: 'test',
        },
      }),
    ).toBeUndefined();
  });
});
