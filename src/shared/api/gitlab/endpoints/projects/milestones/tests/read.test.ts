import { afterEach, expect, it, vi } from 'vitest';
import { milestoneProgress, readMilestones } from '../read';
import { fixture, group, local, project, signal } from './fixture';

afterEach(() => vi.unstubAllGlobals());
it('retains only own and ancestor milestones with pages and separate owner identities', async () => {
  const { reads, fetch } = fixture();
  const report = await readMilestones(project, signal);
  expect(report.items).toMatchObject([
    { id: 11, own: true, description: '', start: '2026-01-01' },
    { id: 21, own: false, group: 3, start: '' },
  ]);
  expect(report.access).toMatchObject({
    create: true,
    manage: true,
    parent: { id: 3, fullPath: 'team', promote: true },
  });
  expect(reads).toHaveLength(2);
  expect(
    reads.every((url) => url.searchParams.get('include_ancestors') === 'true'),
  ).toBe(true);
  expect(
    fetch.mock.calls.slice(1).every(([, init]) => init?.cache === 'no-store'),
  ).toBe(true);
  const found = await readMilestones(group, signal);
  expect(found.items).toMatchObject([{ id: 21, own: true }]);
  expect(reads.at(-1)?.searchParams.get('include_descendants')).toBe('false');
});
it.each([0, 5, 10, 15, 20, 30, 40, 50, 99])(
  'checks Planner access at level %i on both resources',
  async (level) => {
    const { state } = fixture();
    state.level = level;
    state.parentLevel = level;
    const planner = [15, 20, 30, 40, 50].includes(level);
    const access = (await readMilestones(project, signal)).access;
    expect(access).toMatchObject({
      manage: planner,
      create: planner,
      parent: { promote: planner },
    });
    expect((await readMilestones(group, signal)).access.manage).toBe(planner);
  },
);
it.each([
  { pending: true },
  { archived: true },
  { read: false },
  { wrongPath: true },
  { actor: '' },
])('blocks inaccessible or replaced resources %o', async (patch) => {
  const { state, reads } = fixture();
  Object.assign(state, patch);
  await expect(readMilestones(project, signal)).rejects.toThrow();
  expect(reads).toHaveLength(0);
});
it.each([
  { id: 0 },
  { iid: -1 },
  { project_id: 8 },
  { group_id: 3 },
  { project_id: undefined },
  { updated_at: 'bad' },
  { state: 'merged' },
  { title: ' ' },
  { start_date: '2026-02-29' },
  { description: 55 },
  { id: 21 },
])('rejects an inconsistent milestone %o', async (patch) => {
  const { state } = fixture();
  Object.assign(state.project[0], patch);
  await expect(readMilestones(project, signal)).rejects.toThrow();
});
it('does not accept project records as direct group milestones', async () => {
  const { state } = fixture();
  state.group = [local];
  await expect(readMilestones(group, signal)).rejects.toMatchObject({
    key: 'milestones.changed',
  });
});
it('loads optional progress only for a matching actor, milestone and valid counts', async () => {
  const { state } = fixture();
  const report = await readMilestones(project, signal);
  const load = () =>
    milestoneProgress(project, report.access.actor, report.items[0], signal);
  expect(await load()).toEqual({ closed: 5, total: 9 });
  state.stats.closedIssuesCount = 10;
  expect(await load()).toBeUndefined();
  state.stats.closedIssuesCount = 2;
  state.actor = 'gid://gitlab/User/1';
  expect(await load()).toBeUndefined();
});
it('retains abort reasons without treating a cancellation as an API failure', async () => {
  const { fetch } = fixture();
  await expect(readMilestones(group, AbortSignal.abort('closed'))).rejects.toBe(
    'closed',
  );
  expect(fetch).not.toHaveBeenCalled();
});
