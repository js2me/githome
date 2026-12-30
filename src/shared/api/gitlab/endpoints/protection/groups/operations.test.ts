import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { reviewPattern } from '@/shared/lib/gitlab/protection/patterns';
import type { ToolScope } from '../../administration/tools';
import type { Rule } from '../rules';
import { newGroupRule } from './grants';
import {
  applyGroupRule,
  listGroupRules,
  type RuleChange,
  verifiedGroupRule,
} from './operations';
import { groupRoles } from './roles';

const path = '/groups/2/protected_branches';
const main: Rule = {
  ...newGroupRule(),
  id: 4,
  name: 'release/*',
  merge_access_levels: [{ id: 21, access_level: 40 }],
  push_access_levels: [{ id: 22, access_level: 0 }],
  unprotect_access_levels: [{ id: 23, access_level: 40 }],
};
const role = {
  id: 5,
  group_id: 2,
  name: 'Team QA',
  base_access_level: 30,
  read_code: true,
};
const other = { ...main, id: 9, name: '*-stable' };
const update = {
  draft: { ...main, allow_force_push: true },
  original: main,
  roles: [],
  review: reviewPattern(main.name, [main, other], []),
};
function fixture() {
  const controller = new AbortController();
  const scope: ToolScope = {
    connection: {
      gitlabUrl: 'https://git.example.test',
      id: 'account',
      gitToken: 'fixture',
    },
    resource: {
      kind: 'groups',
      id: 2,
      name: 'Group',
      description: '',
      path: 'team',
      fullPath: 'team',
      pending: false,
      visibility: 'private',
    },
    signal: controller.signal,
  };
  const state = {
    version: '19.7.0-ee',
    allowed: true,
    deleted: false,
    failed: false,
    group: { id: 2, full_path: 'team' } as Record<string, unknown>,
    rules: [main, other] as Rule[],
    roles: [
      role,
      { ...role, id: 6, group_id: null },
      { ...role, id: 7, group_id: 77 },
    ],
  };
  const writes: unknown[] = [];
  const reads: string[] = [];
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith('/api/graphql')) {
      return Response.json({
        data: {
          subject: {
            id: 'gid://gitlab/Group/2',
            markedForDeletion: state.deleted,
            userPermissions: { edit: state.allowed },
          },
        },
      });
    }
    const route = url.split('/api/v4')[1].split('?')[0];
    if (init.method && init.method !== 'GET') {
      writes.push([
        init.method,
        route,
        init.body ? JSON.parse(String(init.body)) : undefined,
      ]);
      return Response.json({});
    }
    reads.push(route);
    if (route === '/version') return Response.json({ version: state.version });
    if (route.endsWith('/member_roles')) return Response.json(state.roles);
    if (route === '/groups/2') return Response.json(state.group);
    if (route === path && !state.failed) return Response.json(state.rules);
    return Response.json({ message: 'Unavailable' }, { status: 404 });
  });
  vi.stubGlobal('fetch', fetch);
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  return { controller, scope, writes, reads, state, fetch };
}

describe('group protection API', () => {
  it('re-reads root group, permissions and protected refs before each explicit operation', async () => {
    const { scope, state, writes, reads, fetch } = fixture();
    await applyGroupRule(scope, update);
    await applyGroupRule(scope, { ...update, draft: undefined });
    state.rules = [other];
    await applyGroupRule(scope, {
      ...update,
      draft: { ...newGroupRule(), name: main.name },
      original: undefined,
    });
    expect(writes).toEqual([
      ['PATCH', `${path}/release%2F%2A`, { allow_force_push: true }],
      ['DELETE', `${path}/release%2F%2A`, undefined],
      [
        'POST',
        path,
        {
          name: main.name,
          allow_force_push: false,
          code_owner_approval_required: false,
          allowed_to_merge: [{ access_level: 40 }],
          allowed_to_push: [{ access_level: 0 }],
          allowed_to_unprotect: [{ access_level: 40 }],
        },
      ],
    ]);
    expect(reads).toEqual(Array(3).fill(['/groups/2', path]).flat());
    expect(
      fetch.mock.calls.filter(([url]) => url.endsWith('/api/graphql')),
    ).toHaveLength(3);
    for (const [, init] of fetch.mock.calls)
      if (!init.method || init.method === 'GET')
        expect(init.cache).toBe('no-store');
  });
  it.each([
    { id: 7 },
    { full_path: 'renamed' },
    { parent_id: 1 },
    { archived: true },
    { marked_for_deletion_on: '2026-12-31' },
  ])('rejects moved, archived or scheduled groups %o', async (change) => {
    const { scope, state, writes } = fixture();
    Object.assign(state.group, change);
    await expect(applyGroupRule(scope, update)).rejects.toMatchObject({
      key: 'management.changed',
    });
    expect(writes).toEqual([]);
  });
  it.each([{ allowed: false }, { deleted: true }])(
    'stops if GraphQL rights or deletion status changed %o',
    async (change) => {
      const { scope, state, writes } = fixture();
      Object.assign(state, change);
      await expect(applyGroupRule(scope, update)).rejects.toMatchObject({
        key: 'management.editAccessChanged',
      });
      expect(writes).toEqual([]);
    },
  );
  it.each([
    [main],
    [other],
    [main, { ...other, allow_force_push: true }],
    [{ ...main, id: 27 }, other],
    [{ ...main, merge_access_levels: [{ id: 57, access_level: 40 }] }, other],
    [main, other, { ...other, id: 44, name: 'release/build/*' }],
  ])(
    'blocks stale targets and changed intersecting rules',
    async (...rules) => {
      const { scope, state, writes } = fixture();
      state.rules = rules;
      await expect(applyGroupRule(scope, update)).rejects.toThrow();
      expect(writes).toEqual([]);
    },
  );
  it('guards against duplicate creation, a deleted rule and incomplete lists', async () => {
    const { scope, state, writes } = fixture();
    await expect(
      applyGroupRule(scope, { ...update, original: undefined }),
    ).rejects.toThrow();
    state.failed = true;
    await expect(applyGroupRule(scope, update)).rejects.toMatchObject({
      status: 404,
    });
    state.failed = false;
    state.rules = [main, { ...main, id: 100 }];
    await expect(listGroupRules(scope)).rejects.toMatchObject({
      key: 'gitlab.gitlabReturnedAnInvalidList',
    });
    state.rules = [main, { ...other, inherited: true }];
    await expect(listGroupRules(scope)).rejects.toThrow();
    expect(writes).toEqual([]);
  });
  it('requires the server to return the requested configuration', () => {
    expect(verifiedGroupRule([main], update)).toBe(false);
    expect(verifiedGroupRule([{ ...update.draft, id: 22 }], update)).toBe(
      false,
    );
    expect(
      verifiedGroupRule(
        [
          {
            ...update.draft,
            merge_access_levels: [{ id: 2, access_level: 40 }],
          },
        ],
        update,
      ),
    ).toBe(true);
    expect(verifiedGroupRule([main], { ...update, draft: undefined })).toBe(
      false,
    );
    expect(verifiedGroupRule([other], { ...update, draft: undefined })).toBe(
      true,
    );
  });
  it('aborts before any network call after account teardown', async () => {
    const { scope, controller, fetch } = fixture();
    controller.abort();
    await expect(applyGroupRule(scope, update)).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([
    ['19.2.8-ee', []],
    ['19.4.1-ee', [5]],
    ['19.6.5', [5]],
    ['19.7.0-ee', [5, 6]],
    ['20.0.1-ee', [5, 6]],
    ['19.7.0-pre', []],
  ] as const)(
    'accounts for custom roles available in %s',
    async (version, ids) => {
      const { scope, state } = fixture();
      state.version = version;
      expect((await groupRoles(scope)).map((role) => role.id)).toEqual(ids);
    },
  );
  it('on GitLab.com only allows custom roles from this namespace', async () => {
    const { scope, reads } = fixture();
    const saas = {
      ...scope,
      connection: { ...scope.connection, gitlabUrl: 'https://gitlab.com' },
    };
    expect(await groupRoles(saas)).toEqual([role]);
    expect(reads).toEqual(['/version', '/groups/2/member_roles']);
  });
  it('compares role grants again including extra permissions, even with unchanged role ID', async () => {
    const { scope, state, writes } = fixture();
    const proposal: RuleChange = {
      ...update,
      roles: await groupRoles(scope),
      draft: { ...main, merge_access_levels: [{ member_role_id: role.id }] },
    };
    state.roles = [{ ...role, read_code: false }];
    await expect(applyGroupRule(scope, proposal)).rejects.toMatchObject({
      key: 'protection.changed',
    });
    state.version = '19.1.1-ee';
    await expect(applyGroupRule(scope, proposal)).rejects.toMatchObject({
      key: 'protection.changed',
    });
    expect(writes).toEqual([]);
  });
});
