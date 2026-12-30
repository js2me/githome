import type { Resource } from '../management';

export const protocols = ['all', 'ssh', 'http'] as const;
export const runners = [
  'enabled',
  'disabled_and_overridable',
  'disabled_and_unoverridable',
] as const;
export const wikiLevels = ['disabled', 'private', 'enabled'] as const;

export const branchRoles = [0, 30, 40] as const;
type BranchLevel = { access_level: (typeof branchRoles)[number] };
export const branchPermissions = [
  'allowed_to_push',
  'allowed_to_merge',
] as const;
export const branchOptions = [
  'developer_can_initial_push',
  'allow_force_push',
  'code_owner_approval_required',
] as const;
export type BranchDefaults = Record<
  (typeof branchPermissions)[number],
  BranchLevel[]
> &
  Partial<Record<(typeof branchOptions)[number], boolean>>;

export interface GroupSettings {
  default_branch_protection_defaults?: BranchDefaults | null;
  enabled_git_access_protocol?: (typeof protocols)[number];
  shared_runners_setting?: (typeof runners)[number] | 'disabled_with_override';
  require_two_factor_authentication?: boolean;
  require_two_factor_authentication_from_ancestor?: boolean;
  two_factor_grace_period?: number;
  require_sha_for_merge?: boolean;
  lock_require_sha_for_merge?: boolean;
  prevent_sharing_groups_outside_hierarchy?: boolean;
  membership_lock?: boolean;
  show_diff_preview_in_email?: boolean;
}

// GitLab writes this setting as a single JSON object. Never flatten a
// custom role, group grant, unknown field or multiple grants to one role.
export function editableDefaults(resource: Resource) {
  const policy = resource.default_branch_protection_defaults;
  if (resource.kind !== 'groups' || !policy || typeof policy !== 'object')
    return;
  const keys: readonly string[] = [...branchPermissions, ...branchOptions];
  if (Object.keys(policy).some((key) => !keys.includes(key))) return;
  for (const key of branchPermissions) {
    const levels = policy[key];
    if (
      !Array.isArray(levels) ||
      levels.length !== 1 ||
      !levels[0] ||
      Object.keys(levels[0]).length !== 1 ||
      !branchRoles.includes(levels[0].access_level)
    )
      return;
  }
  for (const key of branchOptions)
    if (key in policy && typeof policy[key] !== 'boolean') return;
  return policy;
}

export const isTopGroup = (resource: Resource) =>
  resource.kind === 'groups' &&
  resource.parent_id == null &&
  !resource.fullPath.includes('/');

export function hasGroupAccess(resource: Resource) {
  return (
    resource.kind === 'groups' &&
    ((!!resource.enabled_git_access_protocol && isTopGroup(resource)) ||
      resource.require_two_factor_authentication != null ||
      resource.membership_lock != null ||
      resource.show_diff_preview_in_email != null ||
      (resource.prevent_sharing_groups_outside_hierarchy != null &&
        isTopGroup(resource)) ||
      (!!resource.wiki_access_level &&
        resource.wiki_access_level !== 'public' &&
        wikiLevels.includes(resource.wiki_access_level)))
  );
}

export function hasGroupBranchDefaults(resource: Resource) {
  return (
    resource.kind === 'groups' &&
    ('default_branch' in resource ||
      !!resource.default_branch_protection_defaults)
  );
}
