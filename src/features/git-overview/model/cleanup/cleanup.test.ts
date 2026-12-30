import { expect, it, vi } from 'vitest';
import type { CopyRow } from '../overview';
import { BranchCleanup } from './cleanup';
import { mergedBranches, syncedDefault } from './plan';

const account = {
  id: 'one',
  gitlabUrl: 'https://git.example',
  gitToken: 'test',
  credentialsRevision: 'v1',
};
const head = 'a'.repeat(40);
const sha = 'b'.repeat(40);
function fixture(i = 0) {
  const entry = {
    id: `test-${i}`,
    path: `/work/${i}/app`,
    projectId: 1,
    connectionId: account.id,
  };
  const first = {
    name: 'feature/search',
    sha,
    latest: 'Implement filters',
    merged: true,
  };
  return {
    entry,
    sourceProjectId: 2,
    defaultBranch: 'main',
    projectDefaultBranch: 'release',
    fetched: 'now',
    snapshot: {
      dirty: false,
      latest: 'today',
      checkout: {
        entry,
        branch: 'main',
        head,
        tracking: { remote: 'origin', branch: 'main' },
        remotes: [
          {
            name: 'origin',
            transport: 'web' as const,
            host: 'git.example',
            path: 'fork/app',
          },
        ],
      },
      upstream: { ahead: 0, behind: 0, sha: head, incoming: [] },
      branches: [
        first,
        {
          ...first,
          name: 'bugfix',
          sha: 'c'.repeat(40),
          latest: 'Fix sign-in',
        },
        { ...first, name: 'main' },
        { ...first, name: 'release' },
        { ...first, name: 'open', merged: false },
        { ...first, name: 'worktree', inUse: true },
        { ...first, name: 'moved', sha: 'short' },
      ],
    },
  } satisfies CopyRow;
}
function remove(row: CopyRow, { branch }: { branch: string }): CopyRow {
  return {
    ...row,
    snapshot: {
      ...row.snapshot!,
      branches: row.snapshot!.branches.filter((item) => item.name !== branch),
    },
  };
}
function plan(count = 1) {
  return new BranchCleanup(
    mergedBranches(Array.from({ length: count }, (_, i) => fixture(i))),
    account,
  );
}

it('requires verified clean local and tracking defaults, excludes fork, occupied and unmerged branches', () => {
  const source = fixture();
  const snapshot = source.snapshot;
  const { checkout, upstream } = snapshot;
  for (const row of [
    { ...source, fetched: undefined },
    { ...source, error: 'failed' },
    { ...source, defaultBranch: 'release' },
    { ...source, projectDefaultBranch: undefined },
    { ...source, snapshot: { ...snapshot, dirty: true } },
    {
      ...source,
      snapshot: {
        ...snapshot,
        checkout: {
          ...checkout,
          tracking: { remote: 'origin', branch: 'release' },
        },
      },
    },
    {
      ...source,
      snapshot: { ...snapshot, checkout: { ...checkout, head: sha } },
    },
    {
      ...source,
      snapshot: { ...snapshot, upstream: { ...upstream, ahead: 1 } },
    },
    {
      ...source,
      snapshot: { ...snapshot, upstream: { ...upstream, behind: 1 } },
    },
    {
      ...source,
      snapshot: {
        ...snapshot,
        checkout: { ...checkout, entry: { ...source.entry, path: '/other' } },
      },
    },
  ])
    expect(mergedBranches([row])).toEqual([]);
  expect(syncedDefault(source)).toBe(true);
  expect(
    mergedBranches([source])[0].items.map((item) => item.branch.name),
  ).toEqual(['feature/search', 'bugfix']);
});

it('previews every selected path across filters and never adds hidden branches', async () => {
  const state = plan(3);
  const apply = vi.fn(async (row: CopyRow, op: { branch: string }) =>
    remove(row, op),
  );
  state.preview();
  expect(state.phase).toBe('select');
  state.setSearch('filters');
  state.toggleVisible(true);
  expect(state.selected.size).toBe(3);
  state.setSearch('work/1');
  expect(state.selectedVisible).toBe(1);
  state.toggleVisible(true);
  expect(state.selected.size).toBe(4);
  state.preview();
  expect(state.total).toBe(4);
  expect(state.visible.length).toBe(3);
  state.setSearch('');
  state.toggleVisible(false);
  expect(state.total).toBe(4);
  await state.run(() => account, apply);
  expect(state.phase).toBe('report');
  expect(state.removed).toBe(4);
  expect(apply.mock.calls.map(([row]) => row.entry.id)).toEqual([
    'test-0',
    'test-1',
    'test-2',
    'test-1',
  ]);
  expect(apply.mock.calls[0][1]).toMatchObject({
    kind: 'delete',
    sha,
    branch: 'feature/search',
    syncedHead: head,
  });
  expect(
    apply.mock.calls[3][0].snapshot!.branches.some(
      (item) => item.name === 'feature/search',
    ),
  ).toBe(false);
  await state.run(() => account, apply);
  expect(apply).toHaveBeenCalledTimes(4);
});

it.each(['failed', 'unchanged', 'moved', 'dirty', 'unknown'] as const)(
  'stops only the affected copy after %s',
  async (issue) => {
    const state = plan(2);
    state.toggleVisible(true);
    state.preview();
    const apply = vi.fn(async (row: CopyRow, op: { branch: string }) => {
      const next = remove(row, op);
      if (row.entry.id === 'test-1') return next;
      if (issue === 'failed') throw new Error('failure');
      if (issue === 'unchanged') return row;
      if (issue === 'unknown') return { entry: row.entry };
      if (issue === 'moved')
        next.snapshot!.checkout = { ...next.snapshot!.checkout, head: sha };
      if (issue === 'dirty') next.snapshot!.dirty = true;
      return next;
    });
    await state.run(() => account, apply);
    expect(apply).toHaveBeenCalledTimes(3);
    expect(state.results.size).toBe(3);
    expect(state.removed).toBe(issue === 'dirty' ? 3 : 2);
    expect(state.phase).toBe('report');
  },
);

it.each(['stop', 'token', 'account', 'leave'] as const)(
  'does not dispatch queued operations after %s',
  async (reason) => {
    const state = plan(12);
    const pending = Promise.withResolvers<void>();
    let active: typeof account | undefined = { ...account };
    const apply = vi.fn(async (row: CopyRow, op: { branch: string }) => {
      await pending.promise;
      return remove(row, op);
    });
    state.toggleVisible(true);
    state.preview();
    const task = state.run(() => active, apply);
    expect(state.phase).toBe('running');
    expect(apply).toHaveBeenCalledTimes(3);
    if (reason === 'stop') state.stop();
    if (reason === 'account') active.id = 'other';
    if (reason === 'token') active.credentialsRevision = 'v2';
    if (reason === 'leave') active = undefined;
    pending.resolve();
    await task;
    expect(state.removed).toBe(3);
    expect(state.total).toBe(24);
    expect(apply).toHaveBeenCalledTimes(3);
  },
);
