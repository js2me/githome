import { expect, it } from 'vitest';
import type { Rule } from '@/shared/api/gitlab/endpoints/protection/rules';
import {
  availableBranches,
  overlaps,
  ruleBody,
  samePermissions,
  toggle,
} from './rules';

const rule: Rule = {
  name: 'main',
  allow_force_push: false,
  merge_access_levels: [
    { id: 12, user_id: 1, access_level: 40 },
    { id: 13, group_id: 10 },
    { id: 14, access_level: 40 },
  ],
  push_access_levels: [{ id: 20, deploy_key_id: 7, access_level: 40 }],
};

it('filters existing branches by name and excludes exact rules only', () => {
  const rules = [rule, { ...rule, name: 'release/v1.*' }];
  expect(
    availableBranches(
      [{ name: 'main' }, { name: 'release/v1.2' }, { name: 'dev' }],
      rules,
      'RE',
    ),
  ).toEqual(['release/v1.2']);
  expect(overlaps('main', rules)).toBe(false);
  expect(overlaps('release/v1.2', rules)).toBe(true);
  expect(overlaps('release/v1x2', rules)).toBe(false);
});

it('creates explicit no-access defaults and distinct grants', () => {
  const merge = toggle(toggle([{ access_level: 0 }], { user_id: 1 }), {
    user_id: 2,
  });
  const draft = {
    ...rule,
    merge_access_levels: merge,
    push_access_levels: [{ access_level: 0 }],
  };
  expect(ruleBody(draft)).toEqual({
    name: 'main',
    allow_force_push: false,
    allowed_to_merge: [{ user_id: 1 }, { user_id: 2 }],
    push_access_level: 0,
  });
  expect(toggle(toggle(merge, { user_id: 1 }), { user_id: 2 })).toEqual([
    { access_level: 0 },
  ]);
  expect(
    ruleBody({ ...draft, merge_access_levels: [{ access_level: 40 }] }),
  ).toMatchObject({ merge_access_level: 40 });
});

it('retains unchanged role, group and deploy key grants on PATCH', () => {
  const levels = toggle(toggle(rule.merge_access_levels, { user_id: 1 }), {
    user_id: 2,
  });
  expect(ruleBody({ ...rule, merge_access_levels: levels }, rule)).toEqual({
    allowed_to_merge: [{ id: 12, _destroy: true }, { user_id: 2 }],
  });
  expect(ruleBody({ ...rule, allow_force_push: true }, rule)).toEqual({
    allow_force_push: true,
  });
  expect(samePermissions(rule, { ...rule, merge_access_levels: levels })).toBe(
    false,
  );
  expect(
    samePermissions(rule, {
      ...rule,
      merge_access_levels: rule.merge_access_levels.slice().reverse(),
    }),
  ).toBe(true);
});

it('does not silently drop changes when a server omits grant ids', () => {
  expect(() =>
    ruleBody(
      { ...rule, merge_access_levels: [{ access_level: 0 }] },
      { ...rule, merge_access_levels: [{ user_id: 2 }] },
    ),
  ).toThrow();
});

it('does not let a hidden key, hidden group or custom role masquerade as all Maintainers', () => {
  const hidden = [
    {
      id: 6,
      group_id: null,
      access_level: 40,
      access_level_description: 'Group',
    },
    {
      id: 7,
      deploy_key_id: null,
      access_level: 40,
      access_level_description: 'Deploy key',
    },
    { id: 8, member_role_id: 84, access_level: 40 },
  ];
  const previous = { ...rule, push_access_levels: hidden };
  const push = toggle(hidden, { access_level: 40 });
  expect(push).toEqual([...hidden, { access_level: 40 }]);
  expect(ruleBody({ ...previous, push_access_levels: push }, previous)).toEqual(
    { allowed_to_push: [{ access_level: 40 }] },
  );
  expect(() =>
    ruleBody(
      { ...previous, push_access_levels: [{ access_level: 40 }] },
      previous,
    ),
  ).toThrow();
  expect(
    samePermissions(previous, {
      ...previous,
      push_access_levels: [hidden[0], hidden[0], hidden[2]],
    }),
  ).toBe(false);
});

it('uses scalar defaults for create and id-based deltas for unprotect, keys and Code Owners', () => {
  const draft = {
    ...rule,
    merge_access_levels: [{ access_level: 40 }],
    push_access_levels: [{ deploy_key_id: 42 }],
    unprotect_access_levels: [{ id: 3, access_level: 40 }],
    code_owner_approval_required: true,
  };
  expect(ruleBody(draft)).toEqual({
    name: 'main',
    allow_force_push: false,
    merge_access_level: 40,
    allowed_to_push: [{ deploy_key_id: 42 }],
    unprotect_access_level: 40,
    code_owner_approval_required: true,
  });
  const original = {
    ...draft,
    push_access_levels: [{ id: 5, deploy_key_id: 42, access_level: 40 }],
  };
  expect(
    ruleBody(
      {
        ...draft,
        code_owner_approval_required: false,
        unprotect_access_levels: [{ user_id: 3 }, { group_id: 8 }],
        push_access_levels: [{ deploy_key_id: 24 }],
      },
      original,
    ),
  ).toEqual({
    code_owner_approval_required: false,
    allowed_to_unprotect: [
      { id: 3, _destroy: true },
      { user_id: 3 },
      { group_id: 8 },
    ],
    allowed_to_push: [{ id: 5, _destroy: true }, { deploy_key_id: 24 }],
  });
  expect(ruleBody({ ...original, allow_force_push: true }, original)).toEqual({
    allow_force_push: true,
  });
});

it('forbids dropping the final unprotect grant, granting keys elsewhere or changing unreported fields', () => {
  const original = {
    ...rule,
    unprotect_access_levels: [{ id: 20, access_level: 40 }],
  };
  for (const levels of [[], [{ access_level: 0 }], [{ deploy_key_id: 2 }]]) {
    expect(() =>
      ruleBody({ ...original, unprotect_access_levels: levels }, original),
    ).toThrow();
  }
  expect(
    toggle(original.unprotect_access_levels, { access_level: 40 }, true),
  ).toEqual([]);
  expect(() =>
    ruleBody({ ...rule, merge_access_levels: [{ deploy_key_id: 5 }] }, rule),
  ).toThrow();
  expect(() =>
    ruleBody({ ...rule, code_owner_approval_required: true }, rule),
  ).toThrow();
  expect(() => ruleBody(original, rule)).toThrow();
  expect(() => ruleBody({ ...rule, inherited: true }, rule)).toThrow();
  expect(() => ruleBody(rule, { ...rule, inherited: true })).toThrow();
});

it('distinguishes unchanged implicit defaults, changed Code Owners and concurrent grant recreation', () => {
  const empty = {
    ...rule,
    unprotect_access_levels: [],
    code_owner_approval_required: false,
  };
  expect(ruleBody({ ...empty, allow_force_push: true }, empty)).toEqual({
    allow_force_push: true,
  });
  expect(samePermissions(empty, rule)).toBe(false);
  expect(
    samePermissions(empty, { ...empty, code_owner_approval_required: true }),
  ).toBe(false);
  const recreated = {
    ...rule,
    push_access_levels: [{ ...rule.push_access_levels[0], id: 777 }],
  };
  expect(samePermissions(recreated, rule)).toBe(true);
  expect(samePermissions(recreated, rule, true)).toBe(false);
});
