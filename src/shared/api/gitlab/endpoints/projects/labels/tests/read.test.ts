import { afterEach, expect, it, vi } from 'vitest';
import { readLabels } from '../read';
import { fixture, group, parent, project, signal } from './fixture';

afterEach(() => vi.unstubAllGlobals());
it('uses every page and checks local ownership by id, not title', async () => {
  const { reads, fetch } = fixture();
  const report = await readLabels(project, signal);
  expect(report.items).toMatchObject([
    { own: true, id: 11, priority: 0, name: 'triage', issues: 3 },
    { own: false, id: 20, priority: null, name: 'triage', issues: 3 },
  ]);
  expect(report.access).toMatchObject({
    manage: true,
    create: true,
    parent: { promote: true, id: 3, fullPath: 'team' },
  });
  expect(reads).toHaveLength(3);
  for (const url of reads) {
    const query = url.searchParams;
    expect(query.get('with_counts')).toBe(query.get('include_ancestor_groups'));
    expect(query.has('archived')).toBe(false);
  }
  expect(
    fetch.mock.calls.slice(1).every(([, init]) => init?.cache === 'no-store'),
  ).toBe(true);
});
it('excludes descendants and projects when loading a group, retains separate inherited names', async () => {
  const { state, reads } = fixture();
  state.ancestors = [{ ...parent, id: 25, archived: true }];
  const report = await readLabels(group, signal);
  expect(report.items).toMatchObject([
    { own: true, id: 20 },
    { own: false, id: 25, archived: true },
  ]);
  expect(report.access.parent).toBeUndefined();
  expect(
    reads.every(
      (url) =>
        url.searchParams.get('include_descendant_groups') === 'false' &&
        url.searchParams.get('only_group_labels') === 'true',
    ),
  ).toBe(true);
});
it.each([0, 5, 10, 15, 20, 30, 40, 50, 60])(
  'checks Planner grants for role %i in both resources',
  async (level) => {
    const { state } = fixture();
    state.level = level;
    for (const scope of [project, group]) {
      const access = (await readLabels(scope, signal)).access;
      expect(access.manage).toBe([15, 20, 30, 40, 50].includes(level));
      expect(access.create).toBe(access.manage);
    }
  },
);
it('checks distinct group create and admin grants and real parent membership', async () => {
  const { state } = fixture();
  state.manage = false;
  expect((await readLabels(group, signal)).access).toMatchObject({
    create: true,
    manage: false,
  });
  expect((await readLabels(project, signal)).access.parent?.promote).toBe(
    false,
  );
  state.manage = true;
  state.parentLevel = 10;
  expect((await readLabels(project, signal)).access.parent?.promote).toBe(
    false,
  );
  state.missingOwner = true;
  expect((await readLabels(project, signal)).access.parent).toBeUndefined();
  state.level = 0;
  state.admin = true;
  expect((await readLabels(project, signal)).access.manage).toBe(true);
});
it.each(['archived', 'pending', 'wrong', 'ownMismatch'] as const)(
  'stops on %s',
  async (key) => {
    const { state } = fixture();
    state[key] = true;
    await expect(readLabels(project, signal)).rejects.toMatchObject({
      key: ['archived', 'pending'].includes(key)
        ? 'resourceLabels.denied'
        : 'resourceLabels.changed',
    });
  },
);
it.each([
  { id: 0 },
  { id: 20 },
  { priority: -1 },
  { color: 'url(https://outside.invalid/)' },
  { archived: undefined },
  { is_project_label: false },
  { project_id: 2 },
])('rejects malformed or inconsistent rows %o', async (row) => {
  const { state } = fixture();
  Object.assign(state.project[0], row);
  await expect(readLabels(project, signal)).rejects.toThrow();
});
it('conceals upstream error details and preserves abort reasons', async () => {
  const { state } = fixture();
  state.readStatus = 429;
  await expect(readLabels(project, signal)).rejects.toMatchObject({
    key: 'resourceLabels.limited',
  });
  const aborted = AbortSignal.abort('closed');
  await expect(readLabels(project, aborted)).rejects.toBe('closed');
});
