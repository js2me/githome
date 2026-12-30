import { afterEach, expect, it, vi } from 'vitest';
import type { Rule } from '@/shared/api/gitlab/endpoints/protection/rules';
import { reviewPattern } from '@/shared/lib/gitlab/protection/patterns';
import {
  canManage,
  canUnprotect,
  editableFeatures,
  emptyRule,
} from './authorization';
import { type Modification, verified, writeRule } from './write';

const scope = {
  projectId: 7,
  connection: {
    id: 'account',
    gitlabUrl: 'https://gitlab.example',
    gitToken: 'fixture',
  },
};
const signal = new AbortController().signal;
const project = {
  id: 7,
  path_with_namespace: 'team/test',
  web_url: 'https://gitlab.example/team/test',
  name: 'sample',
  permissions: { project_access: { access_level: 40 } },
};
const rule: Rule = {
  ...emptyRule({ unprotect: true, owners: true }),
  id: 4,
  name: 'main',
  push_access_levels: [{ id: 7, access_level: 0 }],
  unprotect_access_levels: [{ id: 9, access_level: 40 }],
};
const review = reviewPattern('main', [rule], []);
const edit: Modification = {
  original: rule,
  draft: { ...rule, code_owner_approval_required: true },
  review,
};
function server(rules: Rule[] = [rule]) {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(Response.json(project))
    .mockResolvedValueOnce(Response.json(rules));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}
const writes = (fetch: ReturnType<typeof server>) =>
  fetch.mock.calls.filter(([, o]) => o?.method && o.method !== 'GET');
afterEach(() => vi.unstubAllGlobals());

it('uses capabilities reported by GitLab and never substitutes premium defaults on old rules', () => {
  const basic = emptyRule({});
  expect(
    editableFeatures({ owners: true, unprotect: true }, [rule], basic),
  ).toMatchObject({ owners: false, unprotect: false });
  expect(
    editableFeatures(
      { owners: false, unprotect: false, members: false },
      [rule],
      rule,
    ),
  ).toEqual({ owners: false, unprotect: false, members: false });
  expect(editableFeatures({}, [rule], rule)).toMatchObject({
    owners: true,
    unprotect: true,
  });
  expect(
    emptyRule(editableFeatures({ owners: true, unprotect: true }, [])),
  ).toMatchObject({
    code_owner_approval_required: false,
    unprotect_access_levels: [{ access_level: 40 }],
  });
  expect(basic).not.toHaveProperty('unprotect_access_levels');
  expect(canManage({ ...project, archived: true })).toBe(false);
  expect(canManage({ ...project, marked_for_deletion_at: 'pending' })).toBe(
    false,
  );
  expect(canManage({ ...project, repository_access_level: 'disabled' })).toBe(
    false,
  );
});

it('authorizes implicit, explicit and custom-role unprotect grants without widening hidden group access', async () => {
  await expect(canUnprotect(scope, project, [], signal)).resolves.toBe(true);
  const custom = {
    ...project,
    permissions: { project_access: { access_level: 40, member_role_id: 9 } },
  };
  await expect(
    canUnprotect(scope, custom, [{ member_role_id: 9 }], signal),
  ).resolves.toBe(true);
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(Response.json({ id: 5 }))
    .mockResolvedValueOnce(Response.json({ id: 5 }))
    .mockResolvedValueOnce(Response.json({ id: 5, access_level: 30 }));
  vi.stubGlobal('fetch', fetch);
  await expect(
    canUnprotect(
      scope,
      project,
      [{ group_id: null, access_level: 40, access_level_description: 'Group' }],
      signal,
    ),
  ).resolves.toBe(false);
  await expect(
    canUnprotect(scope, project, [{ group_id: 9 }], signal),
  ).resolves.toBe(true);
  expect(fetch.mock.calls.at(-1)?.[0]).toContain('/groups/9/members/5');
});
it('does not write a rule changed, replaced or inherited while the form was open', async () => {
  for (const latest of [
    { ...rule, code_owner_approval_required: true },
    { ...rule, unprotect_access_levels: [] },
    { ...rule, inherited: true },
    { ...rule, id: 81 },
  ]) {
    const fetch = server([latest]);
    await expect(writeRule(scope, edit, [], signal)).rejects.toThrow();
    expect(writes(fetch)).toHaveLength(0);
  }
});
it('prevents self-lockout and rejects write key revocation after a confirmation', async () => {
  const lock = server().mockResolvedValueOnce(Response.json({ id: 1 }));
  await expect(
    writeRule(
      scope,
      {
        ...edit,
        draft: { ...rule, unprotect_access_levels: [{ user_id: 4 }] },
      },
      [],
      signal,
    ),
  ).rejects.toMatchObject({ key: 'protection.lockout' });
  expect(writes(lock)).toHaveLength(0);
  const key = { id: 18, title: 'Build' };
  for (const current of [
    { ...key, can_push: false },
    { ...key, title: 'Changed', can_push: true },
  ]) {
    const fetch = server().mockResolvedValueOnce(Response.json([current]));
    await expect(
      writeRule(
        scope,
        {
          ...edit,
          draft: { ...rule, push_access_levels: [{ deploy_key_id: 18 }] },
        },
        [key],
        signal,
      ),
    ).rejects.toThrow();
    expect(writes(fetch)).toHaveLength(0);
  }
});
it('checks creation, removal and post-write mismatches including unexpected access defaults', () => {
  const create: Modification = {
    draft: { ...emptyRule({}), name: 'main' },
    review,
  };
  expect(verified([rule], create)).toBe(true);
  expect(
    verified(
      [{ ...rule, unprotect_access_levels: [{ access_level: 30 }] }],
      create,
    ),
  ).toBe(false);
  expect(verified([rule], edit)).toBe(false);
  expect(
    verified([{ ...rule, code_owner_approval_required: true }], edit),
  ).toBe(true);
  const remove: Modification = { original: rule, review };
  expect(verified([rule], remove)).toBe(false);
  expect(verified([{ ...rule, inherited: true }], remove)).toBe(true);
});
it('encodes literal stars and slashes exactly once on PATCH and DELETE', async () => {
  for (const [name, encoded] of [
    ['*', '%2A'],
    ['release/*', 'release%2F%2A'],
    ['v#%/*', 'v%23%25%2F%2A'],
  ]) {
    for (const method of ['PATCH', 'DELETE']) {
      const original = { ...rule, name };
      const fetch = server([original])
        .mockResolvedValueOnce(Response.json([]))
        .mockResolvedValueOnce(
          method === 'PATCH'
            ? Response.json(original)
            : new Response(null, { status: 204 }),
        );
      const snapshot = {
        original,
        review: reviewPattern(name, [original], []),
      };
      await writeRule(
        scope,
        method === 'PATCH'
          ? { ...snapshot, draft: { ...original, allow_force_push: true } }
          : snapshot,
        [],
        signal,
      );
      const calls = writes(fetch);
      expect(calls).toHaveLength(1);
      expect(calls[0][0]).toContain(
        `/projects/7/protected_branches/${encoded}`,
      );
      expect(calls[0][1]?.method).toBe(method);
    }
  }
});
