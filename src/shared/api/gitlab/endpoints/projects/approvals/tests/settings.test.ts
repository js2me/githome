import { afterEach, describe, expect, it, vi } from 'vitest';
import { type ApprovalChange, mayEditRules } from '../contracts';
import { readApprovals } from '../read';
import { parsePolicy, resetMode, resetPatch, validatePatch } from '../settings';
import { saveApprovals } from '../write';
import { fixture, group, policy, project, setting, signal } from './fixture';

afterEach(() => vi.unstubAllGlobals());
const patch = {
  allow_author_approval: false,
  allow_committer_approval: false,
  require_reauthentication_to_approve: true,
};
const change: ApprovalChange = { type: 'settings', patch, confirmed: true };

describe('Inherited MR approval restrictions', () => {
  it.each([
    { value: true, locked: true, inherited_from: 'instance' },
    { value: true, locked: false, inherited_from: 'group' },
    {
      value: true,
      locked: false,
      inherited_from: null,
      enforced_by_policy: true,
    },
    { value: true, locked: false, inherited_from: 'organization' },
    { value: true, locked: false, inherited_from: null, editable: false },
    { value: false, locked: null, inherited_from: null },
    true,
    undefined,
  ])(
    'never overrides an inherited, unknown or ambiguous setting (%j)',
    (input) => {
      const current = parsePolicy(
        { ...policy(), allow_author_approval: input },
        'projects',
      );
      expect(current.allow_author_approval.lock).toBeTruthy();
      expect(() =>
        validatePatch(current, { allow_author_approval: false }),
      ).toThrow();
      expect(() =>
        validatePatch(current, { allow_committer_approval: false }),
      ).not.toThrow();
    },
  );
  it('rejects changing the legacy password alias when it differs', () => {
    const current = parsePolicy(
      { ...policy(), require_password_to_approve: setting(true, 'group') },
      'projects',
    );
    expect(current.require_reauthentication_to_approve.lock).toBe('group');
    expect(() =>
      validatePatch(current, { require_reauthentication_to_approve: true }),
    ).toThrow();
  });
  it('combines selective Code Owner resets with retention in one request', () => {
    const initial = parsePolicy(policy(), 'projects');
    expect(resetMode(initial)).toBe('all');
    expect(resetPatch(initial, 'owners')).toEqual({
      retain_approvals_on_push: true,
      selective_code_owner_removals: true,
    });
    expect(() =>
      validatePatch(initial, { selective_code_owner_removals: true }),
    ).toThrow();
    const owners = parsePolicy(
      {
        ...policy(),
        retain_approvals_on_push: setting(true),
        selective_code_owner_removals: setting(true),
      },
      'projects',
    );
    expect(resetPatch(owners, 'all')).toEqual({
      retain_approvals_on_push: false,
      selective_code_owner_removals: false,
    });
    expect(resetPatch(owners, 'keep')).toEqual({
      selective_code_owner_removals: false,
    });
    expect(
      resetPatch(parsePolicy(policy(), 'groups'), 'owners'),
    ).toBeUndefined();
    expect(
      resetPatch(
        parsePolicy(
          { ...policy(), retain_approvals_on_push: setting(false, 'group') },
          'projects',
        ),
        'owners',
      ),
    ).toBeUndefined();
  });
  it.each([project, group])(
    'writes only the reviewed patch in $kind',
    async (scope) => {
      const { writes } = fixture(scope);
      const current = await readApprovals(scope, signal);
      const saved = await saveApprovals(scope, current, change, signal);
      expect(writes).toEqual([
        {
          method: 'PUT',
          body: patch,
          path: `/${scope.kind}/${scope.id}/merge_request_approval_setting`,
          date: null,
        },
      ]);
      expect(saved.policy.allow_author_approval.value).toBe(false);
      expect(saved.policy.require_reauthentication_to_approve.value).toBe(true);
    },
  );
  it.each(['gitlab.com', 'corp.gitlab-dedicated.com', 'gitlab.com.'])(
    'keeps settings on %s without probing the self-managed experiment',
    async (host) => {
      const scope = {
        ...group,
        connection: { ...group.connection, gitlabUrl: `https://${host}` },
      };
      const { reads, writes } = fixture(scope);
      const current = await readApprovals(scope, signal);
      expect(current.rulesFailure).toBe('unavailable');
      await saveApprovals(scope, current, change, signal);
      expect(reads.every((path) => !path.endsWith('/approval_rules'))).toBe(
        true,
      );
      expect(writes).toHaveLength(1);
    },
  );
  it('keeps a group policy editable when its experimental rules API is disabled', async () => {
    const { data, writes } = fixture(group);
    data.disabled = true;
    const report = await readApprovals(group, signal);
    expect(mayEditRules(report)).toBe(false);
    await saveApprovals(group, report, change, signal);
    expect(writes).toHaveLength(1);
  });
  it.each([
    'actor',
    'role',
    'archived',
    'pending',
    'denied',
    'restriction',
    'project',
    'license',
    'scope',
    'changed',
    'cancelled',
    'review',
  ] as const)('stops before a write after %s changes', async (reason) => {
    const { data, writes } = fixture();
    const report = await readApprovals(project, signal);
    if (reason === 'actor') data.actor = 'gid://gitlab/User/17';
    if (reason === 'role') data.level = 30;
    if (reason === 'denied') data.editable = false;
    if (reason === 'archived' || reason === 'pending') data[reason] = true;
    if (reason === 'restriction')
      data.settings.allow_author_approval = setting(false, 'group');
    if (reason === 'project') data.fullPath = 'moved/docs';
    if (reason === 'license') data.available = false;
    if (reason === 'changed')
      data.settings.retain_approvals_on_push = setting(true);
    let valid = true;
    if (reason === 'cancelled')
      data.beforeRead = () => {
        valid = false;
      };
    const scope = reason === 'scope' ? { ...project, id: 18 } : project;
    await expect(
      saveApprovals(
        scope,
        report,
        { ...change, confirmed: reason !== 'review' },
        signal,
        () => valid,
      ),
    ).rejects.toThrow();
    expect(writes).toEqual([]);
  });
  it('does not try a subgroup policy even when called outside the UI', async () => {
    const { fetch, data } = fixture(group);
    await expect(
      readApprovals({ ...group, fullPath: 'another/team' }, signal),
    ).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
    data.parent = true;
    await expect(readApprovals(group, signal)).rejects.toThrow();
  });
  it.each(['ignore', 'failAfterWrite'] as const)(
    'does not claim success on %s',
    async (reason) => {
      const { data, writes } = fixture();
      data[reason] = true;
      const report = await readApprovals(project, signal);
      await expect(
        saveApprovals(project, report, change, signal),
      ).rejects.toMatchObject({ key: 'approvalDefaults.uncertain' });
      expect(writes).toHaveLength(1);
    },
  );
});
