import { afterEach, expect, it, vi } from 'vitest';
import { readMilestones } from '../read';
import { saveMilestone } from '../write';
import { fixture, group, local, parent, project, signal } from './fixture';

const fields = {
  title: 'New release',
  description: 'Release notes',
  start: '2028-02-29',
  due: '2028-03-01',
};
const create = { type: 'save', fields } as const;
const update = { ...create, id: 11 } as const;
const close = { type: 'close', id: 11, confirmation: local.title } as const;
const remove = { ...close, type: 'delete' } as const;
const promote = { ...close, type: 'promote' } as const;
afterEach(() => vi.unstubAllGlobals());
it.each([project, group])(
  'creates, clears, closes, reopens and deletes in $kind',
  async (scope) => {
    const { state, writes } = fixture();
    const path = `/${scope.kind}/${scope.id}/milestones`;
    const items = scope === project ? state.project : state.group;
    let report = await readMilestones(scope, signal);
    state.resultId = 37;
    const body = {
      title: fields.title,
      description: fields.description,
      start_date: fields.start,
      due_date: fields.due,
    };
    const created = {
      ...(scope === project ? local : parent),
      ...body,
      id: 37,
      iid: 22,
    };
    state.after = () => {
      items.push(created);
    };
    state.writeStatus = 201;
    report = await saveMilestone(scope, report, create, signal);
    expect(writes.at(-1)).toEqual({
      path,
      method: 'POST',
      body,
      redirect: 'error',
    });
    state.writeStatus = 200;
    state.after = () => {
      Object.assign(created, {
        description: '',
        start_date: null,
        due_date: null,
      });
    };
    report = await saveMilestone(
      scope,
      report,
      {
        type: 'save',
        id: 37,
        fields: { ...fields, description: '', start: '', due: '' },
      },
      signal,
    );
    expect(writes.at(-1)).toMatchObject({
      path: `${path}/37`,
      method: 'PUT',
      body: { description: '', start_date: null, due_date: null },
    });
    for (const type of ['close', 'activate'] as const) {
      state.after = () => {
        created.state = type === 'close' ? 'closed' : 'active';
      };
      report = await saveMilestone(
        scope,
        report,
        { type, id: 37, confirmation: fields.title },
        signal,
      );
      expect(writes.at(-1)).toMatchObject({
        path: `${path}/37`,
        method: 'PUT',
        body: { state_event: type },
      });
    }
    state.writeStatus = 204;
    state.resultId = 0;
    state.after = () => {
      items.pop();
    };
    report = await saveMilestone(
      scope,
      report,
      { type: 'delete', id: 37, confirmation: fields.title },
      signal,
    );
    expect(report.items.some((row) => row.id === 37)).toBe(false);
    expect(writes.at(-1)).toMatchObject({
      method: 'DELETE',
      path: `${path}/37`,
      body: undefined,
    });
  },
);
it('rejects a group title already used by a descendant project', async () => {
  const { state, reads, writes } = fixture();
  state.descendants = [{ ...local, title: fields.title }];
  const report = await readMilestones(group, signal);
  await expect(
    saveMilestone(group, report, create, signal),
  ).rejects.toMatchObject({ key: 'milestones.duplicate' });
  expect(reads.at(-1)?.searchParams.get('include_descendants')).toBe('true');
  expect(reads.at(-1)?.searchParams.get('title')).toBe(fields.title);
  expect(writes).toEqual([]);
});
it.each([
  { title: parent.title },
  { title: local.title },
  { title: '  ' },
  { start: '2028-03-02' },
  { due: '2028-02-30' },
])('refuses duplicate or invalid values %o', async (patch) => {
  const { writes } = fixture();
  const report = await readMilestones(project, signal);
  await expect(
    saveMilestone(
      project,
      report,
      { type: 'save', fields: { ...fields, ...patch } },
      signal,
    ),
  ).rejects.toThrow();
  expect(writes).toEqual([]);
});
it('promotes to the immediate group via POST and checks the resulting group ID in both lists', async () => {
  const { state, reads, writes } = fixture();
  const report = await readMilestones(project, signal);
  state.resultId = 99;
  state.after = () => {
    state.project = [];
    state.group.push({ ...parent, title: local.title, id: 99 });
  };
  const saved = await saveMilestone(project, report, promote, signal);
  expect(writes).toEqual([
    {
      method: 'POST',
      path: '/projects/7/milestones/11/promote',
      body: undefined,
      redirect: 'error',
    },
  ]);
  expect(reads.at(-1)?.pathname).toContain('/groups/3/milestones');
  expect(saved.items.find((row) => row.id === 99)).toMatchObject({
    own: false,
    group: 3,
  });
});
it.each(['parent role', 'personal', 'wrong title', 'group'] as const)(
  'refuses promotion without verified destination and confirmation %s',
  async (mode) => {
    const { state, writes } = fixture();
    if (mode === 'parent role') state.parentLevel = 10;
    state.missingParent = mode === 'personal';
    const scope = mode === 'group' ? group : project;
    const report = await readMilestones(scope, signal);
    const item = scope === group ? parent : local;
    await expect(
      saveMilestone(
        scope,
        report,
        {
          type: 'promote',
          id: item.id,
          confirmation: mode === 'wrong title' ? 'other' : item.title,
        },
        signal,
      ),
    ).rejects.toThrow();
    expect(writes).toEqual([]);
  },
);
it.each([update, close, remove, promote])(
  'does not execute $type through an inherited resource or as guest',
  async (change) => {
    const { state, writes } = fixture();
    const report = await readMilestones(project, signal);
    await expect(
      saveMilestone(project, report, { ...change, id: 21 }, signal),
    ).rejects.toMatchObject({ key: 'milestones.denied' });
    state.level = 10;
    const guest = await readMilestones(project, signal);
    await expect(
      saveMilestone(project, guest, change, signal),
    ).rejects.toMatchObject({ key: 'milestones.denied' });
    expect(writes).toEqual([]);
  },
);
it.each([
  { updated_at: '2026-09-09T09:00:00Z' },
  { title: 'Other' },
  { iid: 9 },
  { description: 'changed' },
  { state: 'closed' },
  { due_date: '2030-04-04' },
])('aborts stale writes after concurrent changes %o', async (patch) => {
  const { state, writes } = fixture();
  const report = await readMilestones(project, signal);
  Object.assign(state.project[0], patch);
  await expect(
    saveMilestone(project, report, remove, signal),
  ).rejects.toMatchObject({ key: 'milestones.changed' });
  expect(writes).toEqual([]);
});
it.each(['account', 'actor', 'parentId', 'rights', 'offline'] as const)(
  'checks %s just before sending',
  async (mode) => {
    const { state, writes } = fixture();
    const scope = { ...project, connection: { ...project.connection } };
    const report = await readMilestones(scope, signal);
    let active = true;
    if (mode === 'actor') state.actor = 'gid://gitlab/User/9';
    if (mode === 'rights') state.level = 10;
    if (mode === 'parentId') state.ownerId = 4;
    if (mode === 'account')
      state.before = () => {
        scope.connection.gitToken = 'other';
      };
    if (mode === 'offline')
      state.before = () => {
        active = false;
      };
    await expect(
      saveMilestone(scope, report, remove, signal, () => active),
    ).rejects.toMatchObject({ key: 'milestones.changed' });
    expect(writes).toEqual([]);
  },
);
it.each([remove, promote, close, create, update])(
  'shows unconfirmed results when GitLab ignored $type',
  async (change) => {
    const { writes } = fixture();
    const report = await readMilestones(project, signal);
    await expect(
      saveMilestone(project, report, change, signal),
    ).rejects.toMatchObject({ key: 'milestones.uncertain' });
    expect(writes).toHaveLength(1);
  },
);
it.each([
  [429, 'resourceLabels.limited'],
  [409, 'milestones.changed'],
  [403, 'milestones.denied'],
  [422, 'milestones.rejected'],
  [500, 'milestones.uncertain'],
] as const)('never retries %s', async (status, key) => {
  const { state, writes } = fixture();
  const report = await readMilestones(project, signal);
  state.writeStatus = status;
  await expect(
    saveMilestone(project, report, remove, signal),
  ).rejects.toMatchObject({ key });
  expect(writes).toHaveLength(1);
});
