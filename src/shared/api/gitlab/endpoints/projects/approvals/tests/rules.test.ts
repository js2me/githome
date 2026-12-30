import { afterEach, describe, expect, it, vi } from 'vitest';
import { findApprovers } from '../approvers';
import { type ApprovalChange, mayEditRules } from '../contracts';
import { readApprovals } from '../read';
import { parseRule, validRule } from '../rules';
import { saveApprovals } from '../write';
import {
  branch,
  fields,
  fixture,
  group,
  project,
  row,
  setting,
  signal,
} from './fixture';

afterEach(() => vi.unstubAllGlobals());
const create: ApprovalChange = {
  type: 'create',
  fields: { ...fields, name: 'New' },
  confirmed: true,
};
const edit: ApprovalChange = {
  type: 'edit',
  id: 51,
  fields: { ...fields, required: 2 },
  confirmed: true,
};
const remove: ApprovalChange = {
  type: 'delete',
  id: 51,
  confirmation: 'Reviews',
};

describe('Shared approval rules', () => {
  it.each([
    { rule_type: 'code_owner' },
    { rule_type: 'report_approver' },
    { rule_type: 'future' },
    { contains_hidden_groups: undefined },
    { inherited: true },
    { editable: false },
    { locked: true },
    { applies_to_all_protected_branches: undefined },
    { protected_branches: undefined },
    { approval_group_rule_id: 32 },
    { approval_policy_rule_id: 17 },
    { users: undefined },
    { source_rule: { approvals_required: 3 } },
    { groups: [], report_type: 'vulnerability' },
    { unknown_restriction: true },
  ])('treats non-local or incomplete rules as read-only (%j)', (patch) => {
    expect(parseRule({ ...row(), ...patch }, 'projects').editable).toBe(false);
  });
  it('does not expose members or a count from a hidden group', () => {
    const hidden = parseRule(
      { ...row(), contains_hidden_groups: true },
      'projects',
    );
    expect(hidden.members).toEqual([]);
    expect(hidden.eligible).toBeUndefined();
    expect(hidden.editable).toBe(false);
  });
  it.each(['instance', 'group', 'policy', 'unknown', 'admin'] as const)(
    'matches %s override restrictions',
    async (reason) => {
      const { data } = fixture();
      data.admin = reason === 'admin';
      data.settings.allow_overrides_to_approver_list_per_merge_request =
        reason === 'policy'
          ? { ...setting(false), enforced_by_policy: true }
          : setting(false, reason === 'admin' ? 'instance' : reason);
      const report = await readApprovals(project, signal);
      expect(mayEditRules(report)).toBe(['group', 'admin'].includes(reason));
    },
  );
  it('requires explicit any-approver selection, valid branch scope and a usable count', () => {
    expect(validRule({ ...fields, members: [] }, 'projects')).toBe(false);
    expect(validRule({ ...fields, members: [], any: true }, 'projects')).toBe(
      true,
    );
    expect(validRule({ ...fields, any: true }, 'projects')).toBe(false);
    expect(validRule({ ...fields, required: 101 }, 'projects')).toBe(false);
    expect(validRule({ ...fields, branches: [] }, 'projects')).toBe(false);
    expect(
      validRule(
        { ...fields, required: 2, members: [fields.members[0]] },
        'projects',
      ),
    ).toBe(false);
    expect(validRule(fields, 'groups')).toBe(false);
    expect(
      validRule({ ...fields, mode: 'protected', branches: [] }, 'groups'),
    ).toBe(true);
  });
  it.each([project, group])(
    'scopes member/group search to $kind',
    async (scope) => {
      const { reads, data } = fixture(scope);
      expect(await findApprovers(scope, 'user', 'ada', signal)).toEqual([
        fields.members[0],
      ]);
      expect(await findApprovers(scope, 'group', 'team', signal)).toEqual([
        fields.members[1],
      ]);
      expect(reads).toEqual(
        scope === group
          ? ['/groups/27/members', '/groups']
          : ['/projects/7/members/all', '/projects/7/groups'],
      );
      data.users = [{ ...data.users[0], state: 'blocked' }];
      expect(await findApprovers(scope, 'user', 'ada', signal)).toEqual([]);
    },
  );
  it.each([create, edit])(
    'writes only direct approvers and verified branch IDs on $type',
    async (change) => {
      const { writes } = fixture();
      const current = await readApprovals(project, signal);
      const result = await saveApprovals(project, current, change, signal);
      expect(writes[0].body).toEqual({
        name: change.fields.name,
        approvals_required: change.fields.required,
        user_ids: [10],
        group_ids: [11],
        applies_to_all_protected_branches: false,
        protected_branch_ids: [4],
      });
      expect(result.rules).toHaveLength(change.type === 'create' ? 2 : 1);
    },
  );
  it('uses direct group members and never sends project-only fields to the group API', async () => {
    const { reads, writes } = fixture(group);
    const current = await readApprovals(group, signal);
    const operation: ApprovalChange = {
      ...edit,
      fields: { ...edit.fields, mode: 'protected', branches: [] },
    };
    await saveApprovals(group, current, operation, signal);
    expect(reads).toContain('/groups/27/members');
    expect(reads).not.toContain('/groups/27/approval_rules/51');
    expect(writes[0]).toMatchObject({
      path: '/groups/27/approval_rules/51',
      method: 'PUT',
    });
    expect(writes[0].body).toEqual({
      name: fields.name,
      approvals_required: 2,
      user_ids: [10],
      group_ids: [11],
    });
  });
  it.each([
    'branch',
    'empty',
    'users',
    'groups',
    'wrongRule',
    'role',
    'multiple',
    'hidden',
    'member',
    'draft',
    'reply',
  ] as const)(
    'refuses invalid state or races before writing (%s)',
    async (reason) => {
      const { data, writes } = fixture();
      const current = await readApprovals(project, signal);
      const operation = structuredClone(edit);
      if (reason === 'branch') data.branches = [{ ...branch, name: 'trunk' }];
      if (reason === 'empty') data.branches = [];
      if (reason === 'users' || reason === 'groups') data[reason] = [];
      if (reason === 'wrongRule') data.wrongRule = true;
      if (reason === 'role') data.level = 30;
      if (reason === 'multiple') data.multiple = false;
      if (reason === 'hidden') data.rules[0].contains_hidden_groups = true;
      if (reason === 'member') data.rules[0].groups = [];
      if (reason === 'draft')
        data.beforeRead = () => {
          operation.fields.name = 'changed';
        };
      if (reason === 'reply') data.rules.push(row());
      await expect(
        saveApprovals(project, current, operation, signal),
      ).rejects.toThrow();
      expect(writes).toEqual([]);
    },
  );
  it('uses the fresh server date for conditional project deletion', async () => {
    const { writes } = fixture();
    const current = await readApprovals(project, signal);
    await expect(
      saveApprovals(
        project,
        current,
        { ...remove, confirmation: 'wrong' },
        signal,
      ),
    ).rejects.toThrow();
    const result = await saveApprovals(project, current, remove, signal);
    expect(result.rules).toEqual([]);
    expect(writes).toEqual([
      {
        path: '/projects/7/approval_rules/51',
        method: 'DELETE',
        body: {},
        date: 'Wed, 30 Dec 2026 12:00:00 GMT',
      },
    ]);
  });
  it('never invents a group DELETE endpoint', async () => {
    const { writes } = fixture(group);
    const current = await readApprovals(group, signal);
    await expect(
      saveApprovals(group, current, remove, signal),
    ).rejects.toThrow();
    expect(writes).toEqual([]);
  });
  it.each([
    [403, 'denied'],
    [412, 'changed'],
    [422, 'rejected'],
    [500, 'uncertain'],
  ] as const)('avoids retry after status %i', async (status, key) => {
    const { data, writes } = fixture();
    data.writeStatus = status;
    const current = await readApprovals(project, signal);
    await expect(
      saveApprovals(project, current, edit, signal),
    ).rejects.toMatchObject({ key: `approvalDefaults.${key}` });
    expect(writes).toHaveLength(1);
  });
  it.each([create, edit, remove])(
    'checks actual persistence after $type',
    async (change) => {
      const { data } = fixture();
      data.ignore = true;
      const current = await readApprovals(project, signal);
      await expect(
        saveApprovals(project, current, change, signal),
      ).rejects.toMatchObject({ key: 'approvalDefaults.uncertain' });
    },
  );
  it('detects a missing prior rule after a successful POST', async () => {
    const { data } = fixture();
    data.unexpectedReplacement = true;
    const current = await readApprovals(project, signal);
    await expect(
      saveApprovals(project, current, create, signal),
    ).rejects.toMatchObject({ key: 'approvalDefaults.uncertain' });
  });
});
