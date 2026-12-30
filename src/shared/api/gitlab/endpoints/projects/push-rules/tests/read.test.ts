import { afterEach, expect, it, vi } from 'vitest';
import { readPushRules } from '../read';
import {
  canDelete,
  canEditField,
  parseRule,
  restricted,
  validField,
} from '../rules';
import { fixture, group, project, rule, signal } from './fixture';

afterEach(() => vi.unstubAllGlobals());

it.each([group, project])(
  'checks both license and identity for $kind',
  async (scope) => {
    const { fetch } = fixture(scope);
    const { report } = await readPushRules(scope, signal);
    expect(report.access).toMatchObject({
      level: 40,
      extra: restricted,
      actor: 'gid://gitlab/User/41',
    });
    expect(report.rule?.values.commit_committer_check).toBe(null);
    expect(canDelete(report)).toBe(true);
    const graph = JSON.parse(String(fetch.mock.calls[0][1]?.body));
    expect(graph.query).toContain(
      scope.kind === 'groups' ? 'license:namespace' : 'subject:project',
    );
    expect(graph.query).toContain('PUSH_RULES');
    for (const key of restricted)
      expect(graph.query).toContain(key.toUpperCase());
    expect(graph.variables).toEqual({ path: scope.fullPath });
    expect(fetch.mock.calls[1][0]).toContain(
      `/api/v4/${scope.kind}/${scope.id}/push_rule`,
    );
    expect(fetch.mock.calls[1][1]).toMatchObject({
      redirect: 'error',
      cache: 'no-store',
    });
  },
);
it.each([
  { actor: 'gid://gitlab/Group/1' },
  { level: 30 },
  { available: false },
  { read: false },
  { archived: true },
  { pending: true },
])('fails closed without access %o', async (invalid) => {
  const { state, fetch } = fixture(group);
  Object.assign(state, invalid);
  await expect(readPushRules(group, signal)).rejects.toMatchObject({
    key: 'pushRules.denied',
  });
  expect(fetch).toHaveBeenCalledTimes(1);
});
it('accepts an instance administrator without membership', async () => {
  const { state } = fixture(group);
  state.admin = true;
  state.level = 0;
  expect((await readPushRules(group, signal)).report.access.admin).toBe(true);
});
it.each([{ id: 101 }, { fullPath: 'new' }, { licensePath: 'new' }])(
  'matches group, path and license namespace %o',
  async (invalid) => {
    const { state } = fixture(group);
    Object.assign(state, invalid);
    await expect(readPushRules(group, signal)).rejects.toMatchObject({
      key: 'pushRules.changed',
    });
  },
);
it('distinguishes project null and group 404 from a forbidden endpoint', async () => {
  for (const scope of [project, group]) {
    const { state } = fixture(scope);
    state.rule = null;
    expect((await readPushRules(scope, signal)).report.rule).toBeUndefined();
    state.literal = true;
    expect((await readPushRules(scope, signal)).report.rule).toBeUndefined();
    for (const status of [401, 403, 404]) {
      state.readStatus = status;
      await expect(readPushRules(scope, signal)).rejects.toMatchObject({
        key: 'pushRules.denied',
      });
    }
  }
  expect(() => parseRule(group, null)).toThrow();
});
it('preserves hidden values and unsupported features, refusing a destructive rewrite', async () => {
  const { state } = fixture(project);
  state.extra = ['reject_non_dco_commits'];
  delete state.rule!.reject_non_dco_commits;
  const { report } = await readPushRules(project, signal);
  expect(report.rule?.values.reject_unsigned_commits).toBe(true);
  expect(canEditField(report, 'reject_non_dco_commits')).toBe(false);
  expect(canEditField(report, 'reject_unsigned_commits')).toBe(false);
  expect(canEditField(report, 'member_check')).toBe(true);
  expect(canDelete(report)).toBe(false);
  state.rule!.new_setting = true;
  const unknown = await readPushRules(project, signal);
  expect(canEditField(unknown.report, 'member_check')).toBe(false);
  expect(canDelete(unknown.report)).toBe(false);
});
it.each([
  { id: -1 },
  { project_id: 8 },
  { created_at: 'invalid' },
  { deny_delete_tag: 0 },
  { max_file_size: null },
  { prevent_secrets: null },
  { branch_name_regex: 42 },
])('rejects invalid push rule %o', (invalid) => {
  expect(() => parseRule(project, { ...rule(project), ...invalid })).toThrow();
});
it('checks GitLab RE2 lengths by code point without executing the expression', () => {
  expect(validField('commit_message_regex', '🦊'.repeat(511))).toBe(true);
  expect(validField('commit_message_regex', '🦊'.repeat(512))).toBe(false);
  expect(validField('commit_message_negative_regex', 'a'.repeat(2047))).toBe(
    true,
  );
  expect(validField('commit_message_negative_regex', 'a'.repeat(2048))).toBe(
    false,
  );
  expect(validField('file_name_regex', 'a\0b')).toBe(false);
  expect(validField('file_name_regex', '(?i)^foo')).toBe(true);
});
