import { afterEach, expect, it, vi } from 'vitest';
import { readPushRules } from '../read';
import type { PushChange } from '../rules';
import { savePushRules } from '../write';
import { date, fixture, group, project, signal } from './fixture';

const edit = {
  type: 'edit',
  patch: { commit_message_regex: ' (?i)fix:  ', max_file_size: 0 },
  confirmed: true,
} as const;

afterEach(() => vi.unstubAllGlobals());

it.each([group, project])(
  'creates, updates and deletes $kind rules with verified results',
  async (scope) => {
    const { state, writes } = fixture(scope);
    const path = `/${scope.kind}/${scope.id}/push_rule`;
    state.rule = null;
    const { report } = await readPushRules(scope, signal);
    const created = await savePushRules(
      scope,
      report,
      { type: 'create', patch: { deny_delete_tag: true }, confirmed: true },
      signal,
    );
    expect(created.rule?.values.deny_delete_tag).toBe(true);
    const updated = await savePushRules(scope, created, edit, signal);
    expect(updated.rule?.values).toMatchObject({
      ...edit.patch,
      deny_delete_tag: true,
    });
    const removed = await savePushRules(
      scope,
      updated,
      { type: 'delete', confirmation: scope.fullPath },
      signal,
    );
    expect(removed.rule).toBeUndefined();
    expect(writes).toEqual([
      {
        method: 'POST',
        path,
        body: { deny_delete_tag: true },
        date: null,
        redirect: 'error',
      },
      { method: 'PUT', path, body: edit.patch, date: null, redirect: 'error' },
      {
        method: 'DELETE',
        path,
        body: undefined,
        date: scope.kind === 'groups' ? date : null,
        redirect: 'error',
      },
    ]);
  },
);
it('accepts explicit opt-out stored as null', async () => {
  const { state } = fixture();
  const { report } = await readPushRules(project, signal);
  state.after = () => {
    state.rule!.reject_unsigned_commits = null;
  };
  const saved = await savePushRules(
    project,
    report,
    { ...edit, patch: { reject_unsigned_commits: false } },
    signal,
  );
  expect(saved.rule?.values.reject_unsigned_commits).toBe(null);
});
it.each([
  { type: 'edit', patch: { max_file_size: 1 }, confirmed: false },
  { type: 'edit', confirmed: true, patch: {} },
  { type: 'create', confirmed: true, patch: { member_check: true } },
  { type: 'delete', confirmation: 'app' },
  { type: 'delete', confirmation: 'team/app ', patch: {} },
  { type: 'delete', confirmation: 'team/app', patch: { member_check: true } },
  { ...edit, patch: { max_file_size: 1.2 } },
  { ...edit, patch: { max_file_size: 2147483648 } },
  { ...edit, patch: { max_file_size: -1 } },
  { ...edit, patch: { max_file_size: 25 } },
  { ...edit, patch: { reject_non_dco_commits: false } },
  { ...edit, patch: { member_check: 'true' } },
  { ...edit, patch: { admin: true } },
  { ...edit, type: 'force' },
])('prevents writes for unsafe or ineffective requests %o', async (change) => {
  const { writes } = fixture();
  const { report } = await readPushRules(project, signal);
  await expect(
    savePushRules(project, report, change as PushChange, signal),
  ).rejects.toThrow();
  expect(writes).toEqual([]);
});
it('refuses to overwrite or delete partially visible settings', async () => {
  const { writes, state } = fixture();
  delete state.rule!.reject_unsigned_commits;
  const { report } = await readPushRules(project, signal);
  for (const change of [
    { type: 'delete', confirmation: project.fullPath },
    { ...edit, patch: { reject_unsigned_commits: false } },
  ] as const)
    await expect(
      savePushRules(project, report, change, signal),
    ).rejects.toMatchObject({ key: 'pushRules.denied' });
  expect(writes).toEqual([]);
  const saved = await savePushRules(project, report, edit, signal);
  expect(saved.rule?.values).not.toHaveProperty('reject_unsigned_commits');
});
it.each([
  'actor',
  'level',
  'extra',
  'rule',
  'identity',
  'created',
  'deleted',
  'abort',
  'token',
  'payload',
  'current',
])('protects the preflight against a change in %s', async (kind) => {
  const scope = { ...project, connection: { ...project.connection } };
  const controller = new AbortController();
  const { state, writes } = fixture(scope);
  const change = { ...edit, patch: { max_file_size: 43 } };
  const { report } = await readPushRules(scope, signal);
  let current = true;
  if (kind === 'actor') state.actor = 'gid://gitlab/User/14';
  if (kind === 'level') state.level = 50;
  if (kind === 'extra') state.extra = [];
  if (kind === 'rule') state.rule!.member_check = true;
  if (kind === 'identity') state.rule!.id = 999;
  if (kind === 'created') state.rule!.created_at = '2026-11-12T04:00:00Z';
  if (kind === 'deleted') state.rule = null;
  state.before = () => {
    if (kind === 'abort') controller.abort();
    if (kind === 'token') scope.connection.gitToken = 'rotated';
    if (kind === 'payload') change.patch.max_file_size = 37;
    if (kind === 'current') current = false;
  };
  await expect(
    savePushRules(scope, report, change, controller.signal, () => current),
  ).rejects.toThrow();
  expect(writes).toEqual([]);
});
it.each([
  'ignored',
  'collateral',
  'changedIdentity',
  'actor',
  'verify',
  'unknown',
  'hidden',
  'nonDelete',
])('does not report success after %s', async (kind) => {
  const { state, writes } = fixture();
  const { report } = await readPushRules(project, signal);
  state.ignore = ['ignored', 'nonDelete'].includes(kind);
  state.after = () => {
    if (kind === 'collateral') state.rule!.member_check = true;
    if (kind === 'changedIdentity') state.rule!.id = 999;
    if (kind === 'actor') state.actor = 'gid://gitlab/User/14';
    if (kind === 'verify') state.readStatus = 403;
    if (kind === 'unknown') state.rule!.extra = 'new';
    if (kind === 'hidden') delete state.rule!.reject_unsigned_commits;
  };
  const change: PushChange =
    kind === 'nonDelete'
      ? { type: 'delete', confirmation: project.fullPath }
      : edit;
  await expect(
    savePushRules(project, report, change, signal),
  ).rejects.toMatchObject({ key: 'pushRules.uncertain' });
  expect(writes).toHaveLength(1);
});
it.each([
  [400, 'invalid'],
  [401, 'denied'],
  [403, 'denied'],
  [404, 'changed'],
  [409, 'changed'],
  [412, 'changed'],
  [422, 'invalid'],
  [429, 'limited'],
  [500, 'uncertain'],
  [202, 'uncertain'],
] as const)('classifies HTTP %s', async (status, key) => {
  const { state, writes } = fixture();
  const { report } = await readPushRules(project, signal);
  state.writeStatus = status;
  await expect(
    savePushRules(project, report, edit, signal),
  ).rejects.toMatchObject({ key: `pushRules.${key}` });
  expect(writes).toHaveLength(1);
});
