import { afterEach, expect, it, vi } from 'vitest';
import type { LabelChange, LabelFields } from '../contracts';
import { readLabels } from '../read';
import { saveLabel } from '../write';
import { fixture, group, local, project, signal } from './fixture';

afterEach(() => vi.unstubAllGlobals());
const fields: LabelFields = {
  name: 'review::QA',
  description: 'For release testing',
  color: '#77aaFF',
  priority: 0,
  archived: false,
};
const create = { type: 'save', fields } as const;
const update = { ...create, id: 11 } as const;
const remove = { type: 'delete', id: 11, confirmation: local.name } as const;
const promote = { ...remove, type: 'promote' } as const;
const subscribe = { type: 'subscribe', id: 11, value: true } as const;
it.each([project, group])(
  'creates, renames and clears fields in $kind with strict REST payloads',
  async (scope) => {
    const { state, writes } = fixture();
    const projectLabel = scope === project;
    const collection = projectLabel ? state.project : state.group;
    const path = projectLabel ? '/projects/7/labels' : '/groups/3/labels';
    const report = await readLabels(scope, signal);
    const values = { ...fields, priority: projectLabel ? 0 : null };
    state.after = () => {
      collection.push({ ...local, ...values, id: 42 });
    };
    const created = await saveLabel(
      scope,
      report,
      { type: 'save', fields: values },
      signal,
    );
    expect(writes[0]).toEqual({
      method: 'POST',
      path,
      redirect: 'error',
      body: {
        name: fields.name,
        color: '#77aaff',
        description: fields.description,
        ...(projectLabel && { priority: 0 }),
      },
    });
    const next = {
      ...values,
      name: 'wip',
      description: '',
      priority: null,
      archived: true,
    };
    state.after = () => {
      Object.assign(collection.at(-1) ?? {}, next);
    };
    await saveLabel(
      scope,
      created,
      { type: 'save', id: 42, fields: next },
      signal,
    );
    expect(writes[1]).toEqual({
      method: 'PUT',
      path: `${path}/42`,
      redirect: 'error',
      body: {
        new_name: 'wip',
        description: '',
        archived: true,
        ...(projectLabel && { priority: null }),
      },
    });
  },
);
it('keeps the current project color on description-only updates and ignores count drift', async () => {
  const { state, writes } = fixture();
  const report = await readLabels(project, signal);
  state.count++;
  state.after = () => {
    state.project[0].description = 'Notes';
  };
  await saveLabel(
    project,
    report,
    { ...update, fields: { ...report.items[0], description: 'Notes' } },
    signal,
  );
  expect(writes[0].body).toEqual({ color: local.color, description: 'Notes' });
});
it.each([remove, promote])(
  'requires an exact name and verifies the GitLab lock before $type',
  async (change) => {
    const { state, writes } = fixture();
    const report = await readLabels(project, signal);
    await expect(
      saveLabel(project, report, { ...change, confirmation: 'Triage' }, signal),
    ).rejects.toMatchObject({ key: 'resourceLabels.invalid' });
    state.locked = true;
    await expect(
      saveLabel(project, report, change, signal),
    ).rejects.toMatchObject({ key: 'resourceLabels.locked' });
    state.locked = false;
    state.lockId = 22;
    await expect(
      saveLabel(project, report, change, signal),
    ).rejects.toMatchObject({ key: 'resourceLabels.changed' });
    expect(writes).toEqual([]);
  },
);
it('uses an ID-only delete after confirmation and verifies removal', async () => {
  const { state, writes } = fixture();
  const report = await readLabels(project, signal);
  state.writeStatus = 204;
  state.after = () => {
    state.project.length = 0;
  };
  const saved = await saveLabel(project, report, remove, signal);
  expect(saved.items).toMatchObject([{ id: 20, own: false }]);
  expect(writes).toEqual([
    {
      method: 'DELETE',
      redirect: 'error',
      path: '/projects/7/labels/11',
      body: undefined,
    },
  ]);
});
it('verifies the original ID in the parent after project promotion, even across a name collision', async () => {
  const { state, reads, writes } = fixture();
  const report = await readLabels(project, signal);
  state.after = () => {
    state.project.length = 0;
    state.group = [local];
  };
  const next = await saveLabel(project, report, promote, signal);
  expect(next.items).toMatchObject([{ own: false, id: 11 }]);
  expect(reads.at(-1)?.pathname).toMatch(/\/groups\/3\/labels$/);
  expect(writes).toEqual([
    {
      method: 'PUT',
      redirect: 'error',
      path: '/projects/7/labels/11/promote',
      body: undefined,
    },
  ]);
});
it.each(['group', 'inherited', 'no parent', 'parent role'] as const)(
  'refuses promotion from %s',
  async (mode) => {
    const { state, writes } = fixture();
    const scope = mode === 'group' ? group : project;
    state.missingOwner = mode === 'no parent';
    if (mode === 'parent role') state.parentLevel = 10;
    const report = await readLabels(scope, signal);
    const id = ['group', 'inherited'].includes(mode) ? 20 : 11;
    await expect(
      saveLabel(scope, report, { ...promote, id }, signal),
    ).rejects.toMatchObject({ key: 'resourceLabels.denied' });
    expect(writes).toEqual([]);
  },
);
it.each([remove, update])(
  'does not $type inherited labels through a child',
  async (change) => {
    const { state, writes } = fixture();
    state.ancestors = [{ ...local, id: 21 }];
    for (const [scope, id] of [
      [project, 20],
      [group, 21],
    ] as const) {
      const report = await readLabels(scope, signal);
      await expect(
        saveLabel(scope, report, { ...change, id }, signal),
      ).rejects.toMatchObject({ key: 'resourceLabels.denied' });
    }
    expect(writes).toEqual([]);
  },
);
it.each([remove, create, update, promote])(
  'allows no Guest $type operation',
  async (change) => {
    const { state, writes } = fixture();
    state.level = 10;
    const report = await readLabels(project, signal);
    await expect(
      saveLabel(project, report, change, signal),
    ).rejects.toMatchObject({ key: 'resourceLabels.denied' });
    expect(writes).toEqual([]);
  },
);
it.each([200, 201, 304])(
  'verifies personal Guest subscription after status %i',
  async (status) => {
    const { state, writes } = fixture();
    state.level = 10;
    state.writeStatus = status;
    const report = await readLabels(project, signal);
    state.after = () => {
      state.project[0].subscribed = true;
    };
    const saved = await saveLabel(project, report, subscribe, signal);
    expect(saved.items[0].subscribed).toBe(true);
    expect(writes[0]).toMatchObject({
      path: '/projects/7/labels/11/subscribe',
      method: 'POST',
      body: undefined,
    });
    state.after = () => {
      state.project[0].subscribed = false;
    };
    await saveLabel(project, saved, { ...subscribe, value: false }, signal);
    expect(writes[1].path).toBe('/projects/7/labels/11/unsubscribe');
  },
);
it.each([
  [304, 'uncertain'],
  [500, 'uncertain'],
  [422, 'rejected'],
  [403, 'denied'],
  [409, 'changed'],
  [429, 'limited'],
] as const)(
  'does not retry an unverified subscription after %i',
  async (status, key) => {
    const { state, writes } = fixture();
    state.writeStatus = status;
    const report = await readLabels(project, signal);
    await expect(
      saveLabel(project, report, subscribe, signal),
    ).rejects.toMatchObject({ key: `resourceLabels.${key}` });
    expect(writes).toHaveLength(1);
  },
);
it.each([
  'actor',
  'role',
  'color',
  'name',
  'description',
  'archive',
  'owner',
  'priority',
  'subscribed',
  'scope',
  'credentials',
  'disconnect',
] as const)('rechecks %s before sending a mutation', async (mode) => {
  const { state, writes } = fixture();
  const scope = { ...project, connection: { ...project.connection } };
  const report = await readLabels(scope, signal);
  let active = true;
  switch (mode) {
    case 'actor':
      state.actor = 'gid://gitlab/User/99';
      break;
    case 'role':
      state.level = 30;
      break;
    case 'color':
      state.project[0].color = '#FFFF00';
      break;
    case 'name':
      state.project[0].name = 'renamed';
      break;
    case 'description':
      state.project[0].description = 'edited';
      break;
    case 'archive':
      state.project[0].archived = true;
      break;
    case 'owner':
      state.project = [];
      state.group = [local];
      break;
    case 'priority':
      state.project[0].priority = 5;
      break;
    case 'subscribed':
      state.project[0].subscribed = true;
      break;
    case 'scope':
      scope.id++;
      break;
    case 'credentials':
      state.before = () => {
        scope.connection.gitToken = 'other';
      };
      break;
    case 'disconnect':
      state.before = () => {
        active = false;
      };
      break;
  }
  await expect(
    saveLabel(scope, report, update, signal, () => active),
  ).rejects.toMatchObject({ key: 'resourceLabels.changed' });
  expect(writes).toEqual([]);
});
it.each([
  { name: ' ' },
  { name: '\nnew' },
  { name: 'triage' },
  { priority: -1 },
  { priority: 0.5 },
  { archived: true, priority: 1 },
  { color: '#abc' },
  { color: 'red' },
])('rejects invalid drafts %o', async (patch) => {
  const { writes } = fixture();
  const report = await readLabels(project, signal);
  await expect(
    saveLabel(
      project,
      report,
      { type: 'save', fields: { ...fields, ...patch } },
      signal,
    ),
  ).rejects.toThrow();
  expect(writes).toEqual([]);
});
it.each([remove, create, update, promote, subscribe] satisfies LabelChange[])(
  'does not report a successful $type if GitLab ignored the mutation',
  async (change) => {
    const { writes } = fixture();
    const report = await readLabels(project, signal);
    await expect(
      saveLabel(project, report, change, signal),
    ).rejects.toMatchObject({ key: 'resourceLabels.uncertain' });
    expect(writes).toHaveLength(1);
  },
);
