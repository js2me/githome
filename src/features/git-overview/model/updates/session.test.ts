import { expect, it } from 'vitest';
import type { SettingsStore } from '@/shared/lib/gitlab/connection/settings';
import type { GitSnapshot } from '@/shared/lib/local-copies/sync';
import { type CopyRow, canPull } from '../overview';
import { OverviewSession, type OverviewView, overviewSession } from './session';

const view: OverviewView = {
  filter: 'demo',
  category: 'incoming',
  selected: ['a'],
  order: { column: 'name', descending: true },
  inspectedId: 'a',
  section: 'branches',
  branchFilter: 'fix',
  position: {
    table: 420,
    content: 120,
    dialog: 0,
    page: 0,
    trigger: 'branches',
  },
};
function row() {
  const entry = {
    connectionId: 'work',
    projectId: 77,
    path: '/work/demo',
    id: 'a',
  };
  const snapshot: GitSnapshot = {
    checkout: {
      entry,
      branch: 'main',
      head: 'aaa',
      tracking: { remote: 'origin', branch: 'main' },
      remotes: [
        {
          name: 'origin',
          transport: 'web',
          host: 'git.example.org',
          path: 'team/demo',
        },
      ],
    },
    upstream: { sha: 'bbb', ahead: 0, behind: 1, incoming: [] },
    latest: 'aaa old subject',
    dirty: false,
    branches: [],
  };
  return { entry, snapshot };
}
const checked = (): CopyRow => ({
  ...row(),
  fetched: '2026-12-30T09:00:00.000Z',
  defaultBranch: 'release',
  projectDefaultBranch: 'main',
  sourceProjectId: 88,
});

it('retains the server check only for matching refs, using the fresh local state', () => {
  const session = new OverviewSession();
  session.remember(view, [checked()]);
  expect(canPull(session.restore(row()))).toBe(true);
  const current = row();
  current.snapshot.dirty = true;
  current.snapshot.latest = 'Fresh subject';
  const restored = session.restore(current);
  expect(restored).toMatchObject({
    fetched: checked().fetched,
    sourceProjectId: 88,
    defaultBranch: 'release',
    projectDefaultBranch: 'main',
    snapshot: { dirty: true, latest: 'Fresh subject' },
  });
  expect(canPull(restored)).toBe(false);
});

const changes: Record<string, (snapshot: GitSnapshot) => void> = {
  head: (s) => {
    s.checkout.head = 'other';
  },
  branch: (s) => {
    s.checkout.branch = 'topic';
  },
  upstream: (s) => {
    s.upstream!.sha = 'other';
  },
  tracking: (s) => {
    s.checkout.tracking!.branch = 'release';
  },
  remote: (s) => {
    s.checkout.remotes[0].path = 'someone/demo';
  },
  missing: (s) => {
    s.upstream = null;
  },
  project: (s) => {
    s.checkout.entry.projectId = 101;
  },
  path: (s) => {
    s.checkout.entry.path = '/work/other';
  },
  account: (s) => {
    s.checkout.entry.connectionId = 'personal';
  },
};
it.each(Object.keys(changes))(
  'invalidates verified metadata on %s change',
  (change) => {
    const session = new OverviewSession();
    const latest = row();
    session.remember(view, [checked()]);
    changes[change](latest.snapshot);
    const restored = session.restore(latest);
    expect(restored.fetched).toBeUndefined();
    expect(restored.defaultBranch).toBeUndefined();
    expect(restored.projectDefaultBranch).toBeUndefined();
    expect(restored.sourceProjectId).toBeUndefined();
    expect(canPull(restored)).toBe(false);
  },
);

it('preserves successful pull checks against their new head and discards failed checks', () => {
  const session = new OverviewSession();
  session.remember(view, [checked()]);
  const after = row();
  after.snapshot.checkout.head = 'bbb';
  after.snapshot.upstream!.behind = 0;
  session.record([{ ...checked(), ...after }]);
  expect(session.restore(row()).fetched).toBeUndefined();
  expect(session.restore(after).fetched).toBe(checked().fetched);
  session.record([{ entry: after.entry, error: 'failed' }]);
  expect(session.restore(after).fetched).toBeUndefined();
});

it('isolates account, server, credentials and window sessions without keeping tokens', () => {
  const work = {
    id: 'work',
    gitlabUrl: 'https://git.example.org',
    credentialsRevision: 'v1',
    gitToken: 'fixture',
  };
  const personal = { ...work, id: 'personal' };
  const accounts = { activeConnection: work, connections: [work, personal] };
  const settings = accounts as unknown as SettingsStore;
  const first = overviewSession(settings)!;
  first.remember(view, [checked()]);
  accounts.activeConnection = personal;
  expect(overviewSession(settings)?.view).toBeUndefined();
  accounts.activeConnection = work;
  expect(overviewSession(settings)?.view).toEqual(view);
  expect(
    overviewSession({ ...accounts } as unknown as SettingsStore)?.view,
  ).toBeUndefined();
  work.credentialsRevision = 'v2';
  expect(overviewSession(settings)?.view).toBeUndefined();
  overviewSession(settings)!.remember(view, [checked()]);
  work.gitlabUrl = 'https://other.example.org';
  expect(overviewSession(settings)?.view).toBeUndefined();
  expect(overviewSession(settings)?.restore(row()).fetched).toBeUndefined();
});
