import { describe, expect, it } from 'vitest';
import type { Rule } from '../rules';
import { editableGroupRule, groupRulePayload, newGroupRule } from './grants';
import { sameRoles } from './roles';

const original: Rule = {
  ...newGroupRule(),
  id: 9,
  name: 'release/*',
  push_access_levels: [{ id: 11, access_level: 0 }],
  merge_access_levels: [
    { id: 21, access_level: 40 },
    { id: 22, access_level: 60 },
  ],
  unprotect_access_levels: [{ id: 31, access_level: 40 }],
};
const role = {
  id: 55,
  name: 'Release manager',
  base_access_level: 30,
  group_id: 2,
  admin_merge_request: true,
};

describe('protected branch grants for a root group', () => {
  it('sets explicit conservative defaults for all levels', () => {
    const draft = { ...newGroupRule(), name: 'main' };
    expect(groupRulePayload(draft, undefined, [])).toEqual({
      name: 'main',
      allowed_to_push: [{ access_level: 0 }],
      allowed_to_merge: [{ access_level: 40 }],
      allowed_to_unprotect: [{ access_level: 40 }],
      allow_force_push: false,
      code_owner_approval_required: false,
    });
  });
  it('only sends changed flags and actual additions or deletions by grant ID', () => {
    const draft = {
      ...original,
      code_owner_approval_required: true,
      push_access_levels: [{ member_role_id: 55 }],
      merge_access_levels: [{ access_level: 60 }, { access_level: 30 }],
    };
    expect(groupRulePayload(draft, original, [role])).toEqual({
      allowed_to_push: [{ id: 11, _destroy: true }, { member_role_id: 55 }],
      allowed_to_merge: [{ id: 21, _destroy: true }, { access_level: 30 }],
      code_owner_approval_required: true,
    });
    expect(() => groupRulePayload(draft, original, [])).toThrow();
    expect(() =>
      groupRulePayload({ ...draft, name: 'other/*' }, original, [role]),
    ).toThrow();
    expect(() => groupRulePayload(original, original, [role])).toThrow();
    expect(() =>
      groupRulePayload({ ...draft, id: 44 }, original, [role]),
    ).toThrow();
  });
  it('does not invent unprotect or CODEOWNERS options on older rules', () => {
    const older = {
      ...original,
      unprotect_access_levels: undefined,
      code_owner_approval_required: undefined,
    };
    expect(
      groupRulePayload({ ...older, allow_force_push: true }, older, []),
    ).toEqual({ allow_force_push: true });
    expect(() =>
      groupRulePayload(
        { ...older, code_owner_approval_required: true },
        older,
        [],
      ),
    ).toThrow();
    expect(() =>
      groupRulePayload(
        { ...older, unprotect_access_levels: [{ access_level: 40 }] },
        older,
        [],
      ),
    ).toThrow();
  });
  it.each([
    { user_id: 77 },
    { group_id: 88 },
    { deploy_key_id: 55 },
    { member_role_id: 99 },
    { member_role_id: 0 },
    { access_level: 40, member_role_name: 'Masked' },
    {
      group_id: null,
      access_level: 40,
      access_level_description: 'Private group',
    },
    { access_level: 20 },
    { access_level: 40, id: undefined },
  ])('locks project, partial, masked or invalid grants %o', (grant) => {
    const current = { ...original, merge_access_levels: [{ id: 2, ...grant }] };
    expect(editableGroupRule(current, [role])).toBe(false);
    expect(() =>
      groupRulePayload({ ...current, allow_force_push: true }, current, [role]),
    ).toThrow();
  });
  it('rejects inherited, ambiguous, unsafe and contradictory rules', () => {
    for (const change of [
      { id: 0 },
      { inherited: true },
      { name: '../root' },
      {
        push_access_levels: [
          { id: 1, access_level: 0 },
          { id: 2, access_level: 40 },
        ],
      },
      {
        push_access_levels: [
          { id: 1, access_level: 40 },
          { id: 1, access_level: 30 },
        ],
      },
      {
        push_access_levels: [
          { id: 1, access_level: 30 },
          { id: 2, access_level: 30 },
        ],
      },
      { unprotect_access_levels: [{ id: 1, access_level: 0 }] },
      { unprotect_access_levels: [{ id: 1, access_level: 60 }] },
    ])
      expect(editableGroupRule({ ...original, ...change }, [role])).toBe(false);
    for (const unprotect_access_levels of [
      [],
      [{ access_level: 0 }],
      [{ access_level: 60 }],
      [{ member_role_id: 55 }],
    ])
      expect(() =>
        groupRulePayload({ ...original, unprotect_access_levels }, original, [
          role,
        ]),
      ).toThrow();
  });
  it('binds every reviewed custom grant to the full definition of that role', () => {
    const rule = {
      ...original,
      push_access_levels: [{ id: 33, member_role_id: 55 }],
    };
    expect(editableGroupRule(rule, [role])).toBe(true);
    expect(sameRoles([role], [{ ...role }], rule)).toBe(true);
    const changed = { ...role, admin_merge_request: false };
    expect(sameRoles([role], [changed], rule)).toBe(false);
    expect(sameRoles([role], [], rule)).toBe(false);
    expect(sameRoles([role], [changed], original)).toBe(true);
    expect(groupRulePayload(original, rule, [role]).allowed_to_push).toEqual([
      { id: 33, _destroy: true },
      { access_level: 0 },
    ]);
  });
});
