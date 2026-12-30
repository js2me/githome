import { describe, expect, it } from 'vitest';
import { resolveGitlabQuickLink } from './gitlab-url';
import { parseIssueLocation } from './issue';

describe('resolveGitlabQuickLink', () => {
  it('keeps a pasted GitLab URL and its fragment', () => {
    const url =
      'https://gitlab.example/group/project/-/merge_requests/42/diffs#note_7';
    expect(resolveGitlabQuickLink(` ${url} `)).toBe(url);
  });

  it('resolves nested MR shorthand relative to the active instance', () => {
    expect(
      resolveGitlabQuickLink('group/team/project!42', 'gitlab.example/gitlab/'),
    ).toBe(
      'https://gitlab.example/gitlab/group/team/project/-/merge_requests/42',
    );
  });

  it('leaves search terms and bare IIDs to the search', () => {
    for (const term of ['beta deployment', 'group/project', '!42', '42']) {
      expect(resolveGitlabQuickLink(term, 'https://gitlab.example')).toBe('');
    }
    expect(resolveGitlabQuickLink('group/project!42')).toBe('');
  });
});

describe('GitLab issue links', () => {
  it('accepts issue references and links on self-managed instances', () => {
    const url = resolveGitlabQuickLink(
      'group/team/project#42',
      'gitlab.example/gitlab/',
    );
    expect(url).toBe(
      'https://gitlab.example/gitlab/group/team/project/-/issues/42',
    );
    expect(parseIssueLocation(`${url}#note_7`)).toEqual({
      origin: 'https://gitlab.example',
      path: '/gitlab/group/team/project',
      iid: 42,
    });
  });

  it('opens project work-item links including tasks and nested self-managed paths', () => {
    expect(
      parseIssueLocation(
        'https://gitlab.example/gitlab/team/repo/-/work_items/12?show=all#note_23',
      ),
    ).toEqual({
      origin: 'https://gitlab.example',
      path: '/gitlab/team/repo',
      iid: 12,
    });
  });
  it('rejects non-issue URLs and invalid IIDs', () => {
    for (const url of [
      'https://gitlab.example/group/project/-/issues/0',
      'https://gitlab.example/group/project/-/work_items/0',
      'https://gitlab.example/groups/team/-/work_items/1',
      'https://gitlab.example/group/project/-/work_items/9/details',
      'https://gitlab.example/group/project/-/issues/1/-/work_items/2',
      'https://gitlab.example/group/project/-/issues/9007199254740992',
      'https://gitlab.example/group/project/-/merge_requests/42',
      'https://user@gitlab.example/group/project/-/issues/42',
    ])
      expect(parseIssueLocation(url)).toBeUndefined();
  });
});
