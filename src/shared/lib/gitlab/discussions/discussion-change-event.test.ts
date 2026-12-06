import { describe, expect, it } from 'vitest';
import type { GitLabNoteDC } from '@/shared/api/gitlab';
import {
  getDiscussionChangeEvents,
  parseDiscussionChangeEvent,
} from './discussion-change-event';

const mrUrl = 'https://gitlab.example/git/group/project/-/merge_requests/13';
const diffPath =
  '/git/group/project/-/merge_requests/13/diffs?diff_id=713#path_3_5';
const systemNote: GitLabNoteDC = {
  id: 42,
  body: `changed this line in [version 3 of the diff](${diffPath})`,
  author: { name: 'Yury Sauko', username: 'ysauko' },
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T13:00:00Z',
  system: true,
};

describe('GitLab discussion change events', () => {
  it('uses the real author and creation date with the version number and diff anchor', () => {
    expect(parseDiscussionChangeEvent(systemNote, mrUrl)).toEqual({
      noteId: 42,
      author: systemNote.author,
      authorName: 'Yury Sauko',
      changedAt: '2026-12-01T10:00:00Z',
      target: 'line',
      versionNumber: 3,
      versionId: 713,
      versionPath: diffPath,
    });
  });

  it('normalizes an absolute URL of the same MR and preserves compare parameters', () => {
    const body =
      'changed this line in [version 3 of the diff]' +
      `(${mrUrl}/diffs?diff_id=713&start_sha=abcd#path_3_5)`;
    expect(
      parseDiscussionChangeEvent({ ...systemNote, body }, mrUrl),
    ).toMatchObject({
      versionId: 713,
      versionPath:
        '/git/group/project/-/merge_requests/13/diffs?diff_id=713&start_sha=abcd#path_3_5',
    });
  });

  it('accepts an actual file event even when GitLab does not link a diff', () => {
    const body = 'changed this file in version 3 of the diff';
    expect(parseDiscussionChangeEvent({ ...systemNote, body }, mrUrl)).toEqual({
      noteId: 42,
      author: systemNote.author,
      authorName: 'Yury Sauko',
      changedAt: '2026-12-01T10:00:00Z',
      target: 'file',
      versionNumber: 3,
    });
  });

  it('skips other activity and user-written copies of the system note', () => {
    expect(
      getDiscussionChangeEvents([
        { ...systemNote, system: false },
        { ...systemNote, body: 'resolved all threads' },
        systemNote,
      ]).map(({ noteId }) => noteId),
    ).toEqual([42]);
  });

  it.each([
    'javascript:alert()',
    `//untrusted.example${diffPath}`,
    `https://untrusted.example${diffPath}`,
    diffPath.replace('/13/', '/9/'),
    diffPath.replace('diff_id=713', 'diff_id=713&diff_id=914'),
    diffPath.replace('diff_id=713', 'diff_id=invalid'),
  ])('does not link to unsafe or unrelated diff targets %s', (href) => {
    const note = {
      ...systemNote,
      body: `changed this line in [version 3 of the diff](${href})`,
    };
    expect(parseDiscussionChangeEvent(note, mrUrl)?.versionId).toBeUndefined();
    expect(
      parseDiscussionChangeEvent(note, mrUrl)?.versionPath,
    ).toBeUndefined();
  });
});
