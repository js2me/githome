import { describe, expect, it } from 'vitest';
import { gitlabMarkdownUserHref } from './user-links';

const connection = { id: 'dev', gitlabUrl: 'https://gitlab.test/install' };

describe('user links in GitLab markdown', () => {
  it('opens server-rendered user mentions and explicit profile URLs internally', () => {
    expect(
      gitlabMarkdownUserHref(connection, '/install/alice', 'user', '42'),
    ).toBe('/users/42?account=dev');
    expect(gitlabMarkdownUserHref(connection, '/install/-/u/alice')).toBe(
      '/users/@alice?account=dev',
    );
  });

  it('leaves groups, repositories, and other hosts unchanged', () => {
    expect(
      gitlabMarkdownUserHref(connection, '/install/team', 'namespace'),
    ).toBeUndefined();
    expect(
      gitlabMarkdownUserHref(connection, '/install/team/repo', 'user', '42'),
    ).toBeUndefined();
    expect(
      gitlabMarkdownUserHref(
        connection,
        'https://other.test/install/-/u/alice',
      ),
    ).toBeUndefined();
  });
});
