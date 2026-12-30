import { expect, it } from 'vitest';
import {
  canDeleteBranch,
  canFetch,
  commitParts,
  copyName,
  matchesFilter,
  matchesQuery,
  sortRows,
  stateOf,
} from './list';
import { type CopyRow, canPull } from './overview';

function repo(id: string, behind = 0, ahead = 0): CopyRow {
  const entry = {
    id,
    projectId: 3,
    path: `/work/group/${id}`,
    connectionId: 'gitlab',
  };
  return {
    entry,
    snapshot: {
      checkout: {
        entry,
        branch: 'main',
        head: 'abcd',
        tracking: { remote: 'origin', branch: 'main' },
        remotes: [
          {
            name: 'origin',
            transport: 'web' as const,
            host: 'git.example.org',
            path: 'team/demo',
          },
        ],
      },
      latest: 'abc1234 2025-03-01 Update colors',
      branches: [],
      dirty: false,
      upstream: {
        behind,
        ahead,
        sha: 'cafe',
        incoming: ['ba7 2025-03-02 New subject'],
      },
    },
  };
}

it('distinguishes checkouts with the same folder name across platforms', () => {
  expect(copyName('/home/frontend/app/')).toEqual({
    name: 'app',
    parent: '/home/frontend/',
  });
  expect(copyName('C:\\work\\app')).toEqual({
    name: 'app',
    parent: 'C:\\work\\',
  });
});

it('keeps unusual commit messages intact while making the SHA and date readable', () => {
  expect(commitParts('af361f1 2026-01-01 feat(ui)  #1')).toEqual({
    sha: 'af361f1',
    date: '2026-01-01',
    subject: 'feat(ui)  #1',
  });
  expect(commitParts('No metadata')).toMatchObject({ subject: 'No metadata' });
  const item = repo('app');
  for (const q of ['group/app', 'main', 'abc1234', 'colors', 'new subject'])
    expect(matchesQuery(item, q)).toBe(true);
  expect(matchesQuery(item, 'absent')).toBe(false);
});

it('keeps unknown counts last and sorts names naturally without mutating registration order', () => {
  const rows = [
    repo('api-10', 0),
    { entry: repo('api-1').entry },
    repo('api-2', 20),
  ];
  expect(sortRows(rows, { column: 'behind', descending: true })).toEqual([
    rows[2],
    rows[0],
    rows[1],
  ]);
  expect(sortRows(rows, { column: 'behind', descending: false })).toEqual([
    rows[0],
    rows[2],
    rows[1],
  ]);
  expect(sortRows(rows, { column: 'name', descending: false })).toEqual([
    rows[1],
    rows[2],
    rows[0],
  ]);
  expect(rows[0].entry.id).toBe('api-10');
});

it('distinguishes divergent and dirty repositories from fast-forward candidates', () => {
  const row = repo('repo', 2, 1);
  expect(stateOf(row)).toBe('diverged');
  expect(matchesFilter(row, 'attention')).toBe(true);
  expect(matchesFilter(row, 'incoming')).toBe(true);
  row.snapshot!.upstream!.ahead = 0;
  expect(stateOf(row)).toBe('clean');
  row.fetched = 'now';
  expect(stateOf(row)).toBe('ready');
  row.snapshot!.dirty = true;
  expect(stateOf(row)).toBe('changes');
  expect(matchesFilter(row, 'changes')).toBe(true);
  expect(canPull(row)).toBe(false);
  expect(canFetch(row)).toBe(true);
  row.error = 'failed';
  expect(stateOf(row)).toBe('error');
  expect(matchesFilter(row, 'attention')).toBe(true);
});

it('disables remote actions without a tracking branch and never offers deletion of the current or default branch', () => {
  const row = repo('r', 3);
  const topic = { name: 'fix', merged: true };
  expect(canDeleteBranch(row, topic)).toBe(false);
  row.defaultBranch = 'develop';
  row.sourceProjectId = row.entry.projectId;
  row.fetched = 'now';
  expect(canDeleteBranch(row, topic)).toBe(true);
  expect(canDeleteBranch(row, { ...topic, name: 'develop' })).toBe(false);
  expect(canDeleteBranch(row, { ...topic, name: 'main' })).toBe(false);
  expect(canDeleteBranch(row, { ...topic, merged: false })).toBe(false);
  row.snapshot!.checkout.tracking = null;
  expect(canFetch(row)).toBe(false);
  expect(canPull(row)).toBe(false);
  expect(stateOf(row)).toBe('untracked');
  row.snapshot!.checkout.branch = null;
  expect(stateOf(row)).toBe('detached');
  expect(canDeleteBranch(row, topic)).toBe(false);
});

it('disables fetch, fast-forward and cleanup for missing or ambiguous remotes', () => {
  const row = repo('r', 1);
  row.defaultBranch = 'main';
  row.sourceProjectId = row.entry.projectId;
  row.fetched = 'now';
  const checkout = row.snapshot!.checkout;
  const [origin] = checkout.remotes;
  for (const remotes of [
    [],
    [origin, origin],
    [{ ...origin, name: 'other' }],
  ]) {
    checkout.remotes = remotes;
    expect(canFetch(row)).toBe(false);
    expect(canPull(row)).toBe(false);
    expect(canDeleteBranch(row, { name: 'topic', merged: true })).toBe(false);
    expect(stateOf(row)).toBe('missingRemote');
    expect(matchesFilter(row, 'attention')).toBe(true);
  }
});

it('protects both the parent and fork defaults and hides cleanup until both are known', () => {
  const row = repo('r');
  row.snapshot!.checkout.branch = 'work';
  row.sourceProjectId = 4;
  row.fetched = 'now';
  row.defaultBranch = 'release';
  const canDelete = (name: string) =>
    canDeleteBranch(row, { name, merged: true });
  expect(canDelete('topic')).toBe(false);
  row.projectDefaultBranch = 'main';
  expect(canDelete('topic')).toBe(true);
  for (const name of ['main', 'release', 'work'])
    expect(canDelete(name)).toBe(false);
});
