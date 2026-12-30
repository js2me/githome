import { afterEach, expect, it, vi } from 'vitest';
import { readBadges } from '../read';
import { saveBadge } from '../write';
import { fields, fixture, group, project, row, signal } from './fixture';

afterEach(() => vi.unstubAllGlobals());
const create = { type: 'save', confirmed: true, fields } as const;
const change = { ...create, id: 11, fields: { ...fields, name: 'Test' } };
const remove = { type: 'delete', id: 11, confirmation: fields.name } as const;
it.each([project, group])(
  'creates, edits and removes only the selected $kind badge',
  async (scope) => {
    const { state, writes } = fixture();
    const isGroup = scope === group;
    const path = `/${scope.kind}/${scope.id}/badges`;
    const collection = isGroup ? state.group : state.project;
    let report = await readBadges(scope, signal);
    const result = row(31, isGroup ? 'group' : 'project');
    state.resultId = result.id;
    state.writeStatus = 201;
    state.after = () => {
      collection.push(result);
    };
    report = await saveBadge(scope, report, create, signal);
    expect(writes.at(-1)).toEqual({
      method: 'POST',
      path,
      redirect: 'error',
      body: {
        name: fields.name,
        link_url: fields.link,
        image_url: fields.image,
      },
    });
    state.writeStatus = 200;
    state.after = () => {
      result.name = 'Test';
    };
    report = await saveBadge(scope, report, { ...change, id: 31 }, signal);
    expect(writes.at(-1)).toEqual({
      method: 'PUT',
      path: `${path}/31`,
      redirect: 'error',
      body: { name: 'Test' },
    });
    state.writeStatus = 204;
    state.after = () => {
      collection.pop();
    };
    report = await saveBadge(
      scope,
      report,
      { ...remove, id: 31, confirmation: 'Test' },
      signal,
    );
    expect(writes.at(-1)).toMatchObject({
      method: 'DELETE',
      path: `${path}/31`,
      body: undefined,
    });
    expect(report.items.some((item) => item.id === 31)).toBe(false);
  },
);
it('requires a typed ID for unnamed badges', async () => {
  const { state, writes } = fixture();
  const report = await readBadges(group, signal);
  const submit = (confirmation: string) =>
    saveBadge(group, report, { ...remove, id: 21, confirmation }, signal);
  await expect(submit('')).rejects.toThrow();
  await expect(submit('21')).rejects.toThrow();
  state.writeStatus = 204;
  state.after = () => {
    state.group = [];
  };
  expect((await submit('#21')).items).toEqual([]);
  expect(writes).toHaveLength(1);
});
it.each([
  { ...create, confirmed: false },
  { ...change, fields },
  { ...change, id: 21 },
  { ...change, fields: { ...fields, image: 'https://bad/?token=hidden' } },
  { ...remove, confirmation: 'build' },
  { ...remove, id: 21, confirmation: '#21' },
] as const)(
  'rejects unconfirmed, invalid or inherited mutations %o',
  async (input) => {
    const { writes } = fixture();
    const report = await readBadges(project, signal);
    await expect(saveBadge(project, report, input, signal)).rejects.toThrow();
    expect(writes).toHaveLength(0);
  },
);
it.each([
  'actor',
  'grant',
  'target',
  'intent',
  'connection',
  'resource',
  'abort',
])('rechecks %s before the request', async (problem) => {
  const { state, writes } = fixture();
  const scope = { ...project, connection: { ...project.connection } };
  const report = await readBadges(scope, signal);
  const request = { ...change, fields: { ...change.fields } };
  const controller = new AbortController();
  if (problem === 'actor') state.actor = 'gid://gitlab/User/63';
  if (problem === 'grant') state.level = 10;
  if (problem === 'target') state.project[0].name = 'Updated elsewhere';
  state.before = () => {
    if (problem === 'intent') request.fields.name = 'Edited';
    if (problem === 'connection') scope.connection.gitToken = 'other';
    if (problem === 'resource') scope.id = 31;
    if (problem === 'abort') controller.abort();
  };
  await expect(
    saveBadge(scope, report, request, controller.signal),
  ).rejects.toThrow();
  expect(writes).toHaveLength(0);
});
it.each([
  [401, 'badges.denied'],
  [403, 'badges.denied'],
  [404, 'badges.changed'],
  [409, 'badges.changed'],
  [422, 'badges.rejected'],
  [429, 'resourceLabels.limited'],
  [500, 'badges.uncertain'],
  [200, 'badges.uncertain'],
] as const)(
  'reports HTTP %i or an ignored update without retrying',
  async (status, key) => {
    const { state, writes } = fixture();
    const report = await readBadges(project, signal);
    state.writeStatus = status;
    await expect(
      saveBadge(project, report, change, signal),
    ).rejects.toMatchObject({ key });
    expect(writes).toHaveLength(1);
  },
);
it('compares the definition independently of the latest commit', async () => {
  const { state } = fixture();
  const report = await readBadges(project, signal);
  state.project[0].rendered_image_url = 'https://images.example/new.svg';
  state.after = () => {
    state.project[0].name = change.fields.name;
  };
  const result = await saveBadge(project, report, change, signal);
  expect(result.items[0].name).toBe('Test');
});
