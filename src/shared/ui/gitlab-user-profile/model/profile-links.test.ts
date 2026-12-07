import { describe, expect, it } from 'vitest';
import {
  gitlabProfileHref,
  publicEmailHref,
  publicWebHref,
} from './profile-links';

describe('GitLab user profile links', () => {
  it('prefers the GitLab profile URL and supports self-hosted subpaths', () => {
    expect(
      gitlabProfileHref(
        {
          username: 'anna',
          web_url: 'https://gitlab.example/custom-profile',
        },
        'https://gitlab.example/team/gitlab',
      ),
    ).toBe('https://gitlab.example/custom-profile');
    expect(
      gitlabProfileHref(
        {
          username: 'anna',
          web_url: 'javascript:alert(1)',
        },
        'gitlab.example/team/gitlab/',
      ),
    ).toBe('https://gitlab.example/team/gitlab/anna');
    expect(
      gitlabProfileHref({ username: '..' }, 'gitlab.example'),
    ).toBeUndefined();
  });

  it('accepts only public web links without embedded credentials', () => {
    expect(publicWebHref(' https://example.org/work ')).toBe(
      'https://example.org/work',
    );
    expect(publicWebHref('file:///profile')).toBeUndefined();
    expect(publicWebHref('https://name:password@example.org/')).toBeUndefined();
  });

  it('builds a mail link without allowing address headers', () => {
    expect(publicEmailHref('anna+team@example.org')).toBe(
      'mailto:anna%2Bteam@example.org',
    );
    expect(publicEmailHref('anna@example.org?bcc=foo')).toBeUndefined();
    expect(publicEmailHref('anna\n@example.org')).toBeUndefined();
  });
});
