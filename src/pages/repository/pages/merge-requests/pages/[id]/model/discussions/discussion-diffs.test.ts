import { describe, expect, it } from 'vitest';
import type {
  GitLabMergeRequestChangeDC,
  GitLabMergeRequestDC,
  GitLabMergeRequestVersionDC,
} from '@/shared/api/gitlab';
import {
  getDiscussionDiffExcerpt,
  getDiscussionRawAnchor,
  getDiscussionRawExcerpt,
  splitDiscussionFileContent,
} from './diff-excerpt';
import {
  findDiscussionDiffChange,
  getDiscussionDiffRevision,
} from './diff-revision';

const change: GitLabMergeRequestChangeDC = {
  old_path: 'src/old.ts',
  new_path: 'src/current.ts',
  new_file: false,
  deleted_file: false,
  renamed_file: true,
  diff: [
    '@@ -10,4 +20,5 @@',
    ' before',
    '-removed',
    '+added',
    '+also added',
    ' unchanged',
    ' after',
    '@@ -40,2 +51,3 @@',
    ' another context line',
    '+another addition',
    ' another line',
  ].join('\n'),
};

describe('discussion diff excerpts', () => {
  it('selects the correct side of an addition or removal', () => {
    const deleted = getDiscussionDiffExcerpt({ old_line: 11 }, change);
    expect(deleted.filter((line) => line.selected)).toEqual([
      expect.objectContaining({
        type: 'delete',
        oldLine: 11,
        newLine: null,
        text: 'removed',
      }),
    ]);
    const added = getDiscussionDiffExcerpt({ new_line: 21 }, change);
    expect(added.filter((line) => line.selected)).toEqual([
      expect.objectContaining({
        type: 'add',
        oldLine: null,
        newLine: 21,
        text: 'added',
      }),
    ]);
  });

  it('anchors unchanged lines using both the old and new line numbers', () => {
    expect(
      getDiscussionDiffExcerpt({ old_line: 12, new_line: 23 }, change)
        .filter((line) => line.selected)
        .map((line) => line.text),
    ).toEqual(['unchanged']);
    expect(
      getDiscussionDiffExcerpt({ old_line: 10, new_line: 23 }, change),
    ).toEqual([]);
  });

  it('decodes GitLab multiline positions and marks the gap between hunks', () => {
    const lines = getDiscussionDiffExcerpt(
      {
        line_range: {
          start: { type: 'new', line_code: 'pathhash_12_22' },
          end: { type: 'new', new_line: 52 },
        },
      },
      change,
    );
    expect(
      lines.filter((line) => line.selected).map((line) => line.text),
    ).toEqual([
      'also added',
      'unchanged',
      'after',
      'another context line',
      'another addition',
    ]);
    expect(lines.filter((line) => line.gapBefore)).toEqual([
      expect.objectContaining({ oldLine: 40, newLine: 51 }),
    ]);
  });

  it('does not mistake a legacy code counter for an old line on an addition', () => {
    const lines = getDiscussionDiffExcerpt(
      {
        new_line: 22,
        line_range: {
          start: { type: 'new', new_line: 21, line_code: 'pathhash_12_21' },
          end: { type: 'new', new_line: 22, line_code: 'pathhash_12_22' },
        },
      },
      change,
    );
    expect(
      lines.filter((line) => line.selected).map((line) => line.text),
    ).toEqual(['added', 'also added']);
  });

  it('shows the first hunk for a file thread but no unrelated code for a missing anchor', () => {
    expect(
      getDiscussionDiffExcerpt({ position_type: 'file' }, change).map(
        ({ newLine, selected }) => [newLine, selected],
      ),
    ).toEqual([
      [20, false],
      [null, false],
      [21, false],
      [22, false],
      [23, false],
      [24, false],
    ]);
    expect(getDiscussionDiffExcerpt({ new_line: 999 }, change)).toEqual([]);
    expect(
      getDiscussionDiffExcerpt({ position_type: 'image' }, change),
    ).toEqual([]);
  });

  it('can show unchanged context from the exact raw snapshot outside a diff hunk', () => {
    const anchor = getDiscussionRawAnchor({ old_line: 8, new_line: 3 });
    if (!anchor) throw new Error('Expected an anchor');
    const lines = getDiscussionRawExcerpt(
      anchor,
      splitDiscussionFileContent('one\r\ntwo\r\nanchored\r\nfour\r\n'),
    );
    expect(
      lines.map(({ oldLine, newLine, selected, text }) => [
        oldLine,
        newLine,
        selected,
        text,
      ]),
    ).toEqual([
      [null, 1, false, 'one'],
      [null, 2, false, 'two'],
      [8, 3, true, 'anchored'],
      [null, 4, false, 'four'],
    ]);
    expect(getDiscussionRawExcerpt(anchor, ['unrelated'])).toEqual([]);
    expect(splitDiscussionFileContent('not\0text')).toEqual([]);
  });
});

describe('discussion diff revisions', () => {
  const detail: GitLabMergeRequestDC = {
    id: 1,
    iid: 1,
    title: 'MR',
    state: 'opened',
    web_url: '/path',
    source_branch: 'feature',
    target_branch: 'main',
    updated_at: '2026-01-01',
    diff_refs: { base_sha: 'base', start_sha: 'start-new', head_sha: 'head' },
  };
  const version: GitLabMergeRequestVersionDC = {
    id: 42,
    base_commit_sha: 'base',
    start_commit_sha: 'start-old',
    head_commit_sha: 'head',
    created_at: detail.updated_at,
  };

  it('finds an exact older diff even with the same source head', () => {
    const position = {
      base_sha: 'base',
      start_sha: 'start-old',
      head_sha: 'head',
    };
    expect(getDiscussionDiffRevision(position, detail, [version])).toEqual({
      outdated: true,
      version,
    });
    expect(
      getDiscussionDiffRevision(
        { ...position, start_sha: 'start-new' },
        detail,
        [version],
      ),
    ).toEqual({ outdated: false, version: undefined });
    expect(
      getDiscussionDiffRevision({ ...position, base_sha: 'unknown' }, detail, [
        version,
      ]),
    ).toEqual({ outdated: true, version: undefined });
  });

  it('requires both paths for an exact rename match', () => {
    const changes = [change];
    expect(
      findDiscussionDiffChange(
        { old_path: 'src/old.ts', new_path: 'src/current.ts' },
        changes,
      ),
    ).toBe(change);
    expect(
      findDiscussionDiffChange({ new_path: 'src/current.ts' }, changes),
    ).toBe(change);
    expect(
      findDiscussionDiffChange(
        { old_path: 'src/unrelated.ts', new_path: 'src/current.ts' },
        changes,
      ),
    ).toBeUndefined();
  });
});
