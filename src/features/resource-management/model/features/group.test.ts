import { expect, it } from 'vitest';
import { editableDefaults } from '@/shared/api/gitlab/endpoints/projects/edits/group';
import type { Resource } from '@/shared/api/gitlab/endpoints/projects/management';
import { buildFields } from '../fields';
import { actionFor, sections } from '../sections';
import { accessSummary } from './access';
import { changedGroupSettings, groupRunnerOptions } from './group';
import { unconfirmedSettings } from './summary';

function policyConfirmed(...args: Parameters<typeof unconfirmedSettings>) {
  return !Object.keys(unconfirmedSettings(...args)).length;
}

const policy = {
  allowed_to_push: [{ access_level: 40 as const }],
  allowed_to_merge: [{ access_level: 30 as const }],
  allow_force_push: true,
  developer_can_initial_push: false,
  code_owner_approval_required: true,
};
const group: Resource = {
  id: 86,
  kind: 'groups',
  name: 'Demo',
  path: 'demo',
  description: '',
  fullPath: 'demo',
  visibility: 'private',
  pending: false,
  parent_id: null,
  default_branch: 'production',
  default_branch_protection_defaults: policy,
  require_sha_for_merge: false,
  lock_require_sha_for_merge: false,
  require_two_factor_authentication: true,
  two_factor_grace_period: 48,
  enabled_git_access_protocol: 'all',
  show_diff_preview_in_email: true,
  membership_lock: true,
  prevent_sharing_groups_outside_hierarchy: true,
  shared_runners_setting: 'enabled',
  wiki_access_level: 'private',
};

function draft(values: Record<string, string> = {}) {
  const form = new FormData();
  for (const key of ['name', 'path', 'description', 'visibility'] as const)
    form.set(key, group[key]);
  for (const [name, value] of Object.entries(values)) form.set(name, value);
  return form;
}
it('groups settings by task only for editable groups and keeps server defaults intact', () => {
  expect(sections(group)).toContain('branchDefaults');
  expect(actionFor('branchDefaults')).toBe('edit');
  expect(sections(group, { edit: false })).not.toContain('branchDefaults');
  expect(sections({ ...group, kind: 'projects' })).not.toContain(
    'branchDefaults',
  );
  const form = draft({
    name: 'Edited',
    enabled_git_access_protocol: 'all',
    shared_runners_setting: 'enabled',
    two_factor_grace_period: '48',
    default_branch: 'production',
    allowed_to_push: '40',
    allowed_to_merge: '30',
  });
  expect(buildFields('edit', group, form)).toEqual({ name: 'Edited' });
  expect(
    groupRunnerOptions({
      ...group,
      shared_runners_setting: 'disabled_with_override',
    }),
  ).toContain('disabled_with_override');
});

it('updates an exact group policy without losing unedited permissions and can return to server naming', () => {
  const form = draft({
    allowed_to_push: '0',
    visible_allow_force_push: '1',
    default_branch: '',
  });
  const fields = buildFields('edit', group, form);
  const updated = {
    ...policy,
    allowed_to_push: [{ access_level: 0 as const }],
    allow_force_push: false,
  };
  expect(fields).toEqual({
    default_branch_protection_defaults: updated,
    default_branch: '',
  });
  expect(
    policyConfirmed(
      {
        ...group,
        default_branch: null,
        default_branch_protection_defaults: updated,
      },
      fields,
    ),
  ).toBe(true);
  expect(policyConfirmed(group, fields)).toBe(false);
  expect(accessSummary(group, fields).rows).toContainEqual(
    expect.objectContaining({ before: 'production' }),
  );
  expect(policy.allow_force_push).toBe(true);
  expect(policy.allowed_to_push[0].access_level).toBe(40);
});

it.each([
  { allowed_to_merge: [{ access_level: 60 }] },
  { allowed_to_push: [{ group_id: 7 }] },
  { allowed_to_push: [{ access_level: 30, group_id: 7 }] },
  { allowed_to_push: [{ access_level: 40 }, { access_level: 30 }] },
  { allowed_to_merge: [] },
  { allowed_to_merge: null },
  { allow_force_push: null },
  { name: 'special' },
])('preserves unsupported group defaults %o', (patch) => {
  const item = {
    ...group,
    default_branch_protection_defaults: { ...policy, ...patch },
  } as Resource;
  expect(editableDefaults(item)).toBeUndefined();
  expect(
    buildFields(
      'edit',
      item,
      draft({
        name: 'Other',
        allowed_to_push: '30',
        visible_allow_force_push: '1',
      }),
    ),
  ).toEqual({ name: 'Other' });
});

it('keeps top-level settings off subgroups, only reads visible checkboxes and includes a meaningful confirmation', () => {
  const form = draft({
    visible_membership_lock: '1',
    visible_prevent_sharing_groups_outside_hierarchy: '1',
    visible_require_sha_for_merge: '1',
    require_sha_for_merge: 'on',
    enabled_git_access_protocol: 'ssh',
    wiki_access_level: 'disabled',
    two_factor_grace_period: '0',
    shared_runners_setting: 'disabled_and_overridable',
  });
  const changes = {
    membership_lock: false,
    require_sha_for_merge: true,
    two_factor_grace_period: 0,
    wiki_access_level: 'disabled',
    shared_runners_setting: 'disabled_and_overridable',
  };
  expect(
    changedGroupSettings(
      { ...group, parent_id: 12, fullPath: 'team/demo' },
      form,
    ),
  ).toEqual(changes);
  expect(changedGroupSettings({ ...group, kind: 'projects' }, form)).toEqual(
    {},
  );
  const fields = buildFields('edit', group, form);
  expect(fields).toEqual({
    ...changes,
    enabled_git_access_protocol: 'ssh',
    prevent_sharing_groups_outside_hierarchy: false,
  });
  const summary = accessSummary(group, fields);
  expect(summary.rows).toContainEqual(
    expect.objectContaining({ before: 'SSH + HTTPS', after: 'SSH' }),
  );
  expect(summary.rows).toContainEqual(
    expect.objectContaining({ before: '48', after: '0' }),
  );
  expect(summary.published).toBe(false);
});

it.each([
  ['two_factor_grace_period', '-1'],
  ['two_factor_grace_period', '0.1'],
  ['two_factor_grace_period', ''],
  ['two_factor_grace_period', '1e6'],
  ['two_factor_grace_period', '2147483648'],
  ['allowed_to_push', '1'],
  ['allowed_to_merge', '30.0'],
  ['enabled_git_access_protocol', 'file'],
  ['shared_runners_setting', 'unknown'],
  ['wiki_access_level', 'public'],
])('rejects invalid %s=%s', (key, value) => {
  expect(() =>
    buildFields('edit', group, draft({ [key]: value, name: 'Other' })),
  ).toThrow();
});
it('detects a skipped access change without reporting unrelated edits or server ordering', () => {
  expect(policyConfirmed(group, { wiki_access_level: 'disabled' })).toBe(false);
  expect(policyConfirmed(group, { description: 'Other' })).toBe(true);
  expect(
    policyConfirmed(group, {
      default_branch_protection_defaults: {
        code_owner_approval_required: true,
        ...Object.fromEntries(Object.entries(policy).reverse()),
      } as typeof policy,
    }),
  ).toBe(true);
});
