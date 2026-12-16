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
