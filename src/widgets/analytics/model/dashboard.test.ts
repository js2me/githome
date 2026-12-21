import { describe, expect, it } from 'vitest';
import type { GitLabCommitDC, GitLabMergeRequestDC } from '@/shared/api/gitlab';
import {
  activityBuckets,
  DAY,
  filterRequests,
  HOUR,
  jiraKeys,
  mergeDuration,
  requestFiles,
  sortRequests,
  summarizeAuthors,
  summarizeRequests,
  toRequestRow,
} from './dashboard';

const request = (
  overrides: Partial<GitLabMergeRequestDC> = {},
): GitLabMergeRequestDC => ({
  id: 1,
  iid: 1,
  title: 'APP-42 Update layout',
  state: 'merged',
  source_branch: 'feature/APP-42',
  target_branch: 'release-2026',
  web_url: '',
  updated_at: '2026-11-25T00:00:00Z',
  created_at: '2026-11-24T00:00:00Z',
  merged_at: '2026-11-25T00:00:00Z',
  author: { name: 'Alice', username: 'alice' },
  ...overrides,
});

describe('repository analytics', () => {
  it('keeps a known avatar when other requests omit it', () => {
    const avatarUrl = 'https://gitlab.example/avatar/alice.png';
    const rows = [
      request(),
      request({ author: { username: 'alice', avatar_url: avatarUrl } }),
      request({ author: { username: 'alice', avatar_url: ' ' } }),
    ].map((request) => toRequestRow(request));

    expect(summarizeAuthors(rows)).toMatchObject([
      { key: '@alice', avatarUrl, count: 3 },
    ]);
  });

  it('uses unique Jira keys from MR content without treating numbered branch names as Jira issues', () => {
    expect(jiraKeys(request({ description: 'See APP-42 and OPS-9' }))).toEqual([
      'APP-42',
      'OPS-9',
    ]);
    expect(
      jiraKeys(
        request({
          title: 'Update README',
          source_branch: 'patch-10',
          target_branch: 'RELEASE-2026',
        }),
      ),
    ).toEqual([]);
  });

  it('combines MR filters and treats !number queries as exact', () => {
    const rows = [
      toRequestRow(request()),
      toRequestRow(request({ iid: 10, title: 'APP-50 Update layout' })),
      toRequestRow(
        request({
          iid: 2,
          title: 'Update layout',
          source_branch: 'feature/docs',
          target_branch: 'main',
        }),
      ),
    ];
    const filters = {
      author: '@alice',
      branch: 'release-2026',
      jira: 'with',
      search: '!1 update',
    } as const;
    expect(
      filterRequests(rows, filters).map(({ request }) => request.iid),
    ).toEqual([1]);
    expect(filterRequests(rows, { ...filters, branch: 'main' })).toEqual([]);
    expect(
      filterRequests(rows, { ...filters, search: 'app-50' }).map(
        ({ request }) => request.iid,
      ),
    ).toEqual([10]);
  });

  it('keeps unknown counts separate from zero and flags file count lower bounds', () => {
    const rows = [
      toRequestRow(request({ changes_count: '0' })),
      toRequestRow(request({ changes_count: '1000+' })),
      toRequestRow(request({ changes_count: 'unavailable' })),
    ];
    expect(requestFiles('0')).toBe(0);
    expect(requestFiles('10files')).toBeNull();
    expect(summarizeRequests(rows)).toMatchObject({
      files: 1000,
      countedFiles: 2,
      filesCapped: true,
    });
    expect(sortRequests(rows, 'files').map((row) => row.files)).toEqual([
      1000,
      0,
      null,
    ]);
  });

  it('uses valid dates for the median and the duration buckets', () => {
    const rows = [
      toRequestRow(request({ created_at: '2026-11-24T23:00:00Z' })),
      toRequestRow(request({ created_at: '2026-11-24T00:00:00Z' })),
      toRequestRow(request({ created_at: undefined })),
    ];
    expect(
      mergeDuration(request({ created_at: '2026-12-01T00:00:00Z' })),
    ).toBeNull();
    expect(summarizeRequests(rows)).toMatchObject({
      timed: 2,
      median: (HOUR + DAY) / 2,
      histogram: [0, 1, 1, 0, 0],
    });
  });

  it('keeps a partial week and excludes events beyond the UTC range', () => {
    const start = Date.parse('2026-11-24T00:00:00Z');
    const commits = [
      { committed_date: '2026-12-01T00:00:00Z' },
      { committed_date: '2026-12-02T00:00:00Z' },
    ] as GitLabCommitDC[];
    const rows = [toRequestRow(request())];
    const buckets = activityBuckets(start, 8, 'week', commits, rows);
    expect(buckets).toEqual([
      { start, end: start + 7 * DAY - 1, commits: 0, mergeRequests: 1 },
      {
        start: start + 7 * DAY,
        end: start + 8 * DAY - 1,
        commits: 1,
        mergeRequests: 0,
      },
    ]);
  });
});
