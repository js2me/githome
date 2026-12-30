import {
  type BranchDefaults,
  branchOptions,
  branchPermissions,
  branchRoles,
  editableDefaults,
  isTopGroup,
  protocols,
  runners,
  wikiLevels,
} from '@/shared/api/gitlab/endpoints/projects/edits/group';
import type {
  Fields,
  Resource,
} from '@/shared/api/gitlab/endpoints/projects/management';
import { t } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';

export const groupToggles = [
  'membership_lock',
  'prevent_sharing_groups_outside_hierarchy',
  'show_diff_preview_in_email',
  'require_two_factor_authentication',
  'require_sha_for_merge',
  'lock_require_sha_for_merge',
] as const;
export type GroupToggle = (typeof groupToggles)[number];

export function groupToggleAvailable(resource: Resource, key: GroupToggle) {
  return (
    resource.kind === 'groups' &&
    typeof resource[key] === 'boolean' &&
    (key !== 'prevent_sharing_groups_outside_hierarchy' || isTopGroup(resource))
  );
}

export function groupRunnerOptions(resource: Resource) {
  const value = resource.shared_runners_setting;
  if (resource.kind !== 'groups' || !value) return;
  if (value === 'disabled_with_override') return [...runners, value] as const;
  return runners.includes(value) ? runners : undefined;
}

export function groupProtocolOptions(resource: Resource) {
  const value = resource.enabled_git_access_protocol;
  return isTopGroup(resource) && value && protocols.includes(value)
    ? protocols
    : undefined;
}

export function groupWikiOptions(resource: Resource) {
  const value = resource.wiki_access_level;
  return resource.kind === 'groups' &&
    value &&
    value !== 'public' &&
    wikiLevels.includes(value)
    ? wikiLevels
    : undefined;
}

export const roleLabel = (value: number) =>
  t(
    value === 30
      ? 'team.developer'
      : value === 40
        ? 'team.maintainer'
        : 'management.nobody',
  ) + (value > 0 ? '+' : '');
export const runnerLabel = (
  value: NonNullable<Resource['shared_runners_setting']>,
) => t(`groupPolicy.${value}`);
export const protocolLabel = (
  value: NonNullable<Resource['enabled_git_access_protocol']>,
) => (value === 'all' ? 'SSH + HTTPS' : value === 'ssh' ? 'SSH' : 'HTTPS');
export const wikiLabel = (value: string) =>
  t(
    value === 'enabled'
      ? 'groupPolicy.wikiEnabled'
      : value === 'private'
        ? 'featureAccess.private'
        : 'featureAccess.disabled',
  );

function readDefaults(resource: Resource, form: FormData) {
  const original = editableDefaults(resource);
  if (!original) return;
  const next: BranchDefaults = { ...original };
  let changed = false;
  for (const key of branchPermissions) {
    const value = form.get(key);
    if (value === null || value === String(original[key][0].access_level))
      continue;
    const role = branchRoles.find((role) => String(role) === value);
    if (role === undefined) throw new LocalizedError('management.changed');
    next[key] = [{ access_level: role }];
    changed = true;
  }
  for (const key of branchOptions) {
    if (typeof original[key] !== 'boolean' || !form.has(`visible_${key}`))
      continue;
    const value = form.has(key);
    if (value !== original[key]) {
      next[key] = value;
      changed = true;
    }
  }
  return changed ? next : undefined;
}

export function changedGroupSettings(
  resource: Resource,
  form: FormData,
): Fields {
  const result: Fields = {};
  if (resource.kind !== 'groups') return result;
  for (const key of groupToggles) {
    if (!groupToggleAvailable(resource, key) || !form.has(`visible_${key}`))
      continue;
    const value = form.has(key);
    if (value !== resource[key]) result[key] = value;
  }
  const select = (
    key:
      | 'enabled_git_access_protocol'
      | 'shared_runners_setting'
      | 'wiki_access_level',
    choices: readonly string[] | undefined,
  ) => {
    const value = form.get(key);
    if (!choices || value === null || value === resource[key]) return;
    if (typeof value !== 'string' || !choices.includes(value))
      throw new LocalizedError('management.changed');
    result[key] = value;
  };
  select('enabled_git_access_protocol', groupProtocolOptions(resource));
  select('shared_runners_setting', groupRunnerOptions(resource));
  select('wiki_access_level', groupWikiOptions(resource));

  if (
    typeof resource.two_factor_grace_period === 'number' &&
    form.has('two_factor_grace_period')
  ) {
    const hours = String(form.get('two_factor_grace_period')).trim();
    if (!/^\d+$/.test(hours) || Number(hours) > 2147483647)
      throw new LocalizedError('groupPolicy.invalidGrace');
    if (Number(hours) !== resource.two_factor_grace_period)
      result.two_factor_grace_period = Number(hours);
  }
  if ('default_branch' in resource && form.has('default_branch')) {
    const name = String(form.get('default_branch')).trim();
    if (name !== (resource.default_branch ?? '')) result.default_branch = name;
  }
  const defaults = readDefaults(resource, form);
  if (defaults) result.default_branch_protection_defaults = defaults;
  return result;
}

export interface PolicyRow {
  label: string;
  before: string;
  after: string;
}

export function groupSummary(resource: Resource, fields: Fields) {
  const rows: PolicyRow[] = [];
  const hints: string[] = [];
  if (resource.kind !== 'groups') return { rows, hints };
  const yesNo = (value: unknown) =>
    t(value ? 'protection.yes' : 'protection.no');
  const line = (label: string, before: string, after: string) => {
    if (before !== after) rows.push({ label, before, after });
  };
  for (const key of groupToggles) {
    if (key in fields)
      line(t(`groupPolicy.${key}`), yesNo(resource[key]), yesNo(fields[key]));
  }
  if ('two_factor_grace_period' in fields)
    line(
      t('groupPolicy.grace'),
      String(resource.two_factor_grace_period),
      String(fields.two_factor_grace_period),
    );
  if (
    'require_two_factor_authentication' in fields ||
    'two_factor_grace_period' in fields
  )
    hints.push(t('groupPolicy.factorEffect'));
  if ('enabled_git_access_protocol' in fields) {
    line(
      t('groupPolicy.protocol'),
      protocolLabel(resource.enabled_git_access_protocol!),
      protocolLabel(
        fields.enabled_git_access_protocol as NonNullable<
          Resource['enabled_git_access_protocol']
        >,
      ),
    );
    hints.push(t('groupPolicy.protocolHint'));
  }
  if ('shared_runners_setting' in fields)
    line(
      t('groupPolicy.runners'),
      runnerLabel(resource.shared_runners_setting!),
      runnerLabel(
        fields.shared_runners_setting as NonNullable<
          Resource['shared_runners_setting']
        >,
      ),
    );
  if ('wiki_access_level' in fields)
    line(
      'Wiki',
      wikiLabel(resource.wiki_access_level!),
      wikiLabel(String(fields.wiki_access_level)),
    );
  const current = editableDefaults(resource);
  const next = fields.default_branch_protection_defaults as
    | BranchDefaults
    | undefined;
  if ('default_branch' in fields)
    line(
      t('analytics.defaultBranch'),
      resource.default_branch || t('management.serverDefault'),
      String(fields.default_branch) || t('management.serverDefault'),
    );
  if (current && next) {
    for (const key of branchPermissions)
      line(
        t(key === 'allowed_to_push' ? 'protection.push' : 'protection.merge'),
        roleLabel(current[key][0].access_level),
        roleLabel(next[key][0].access_level),
      );
    for (const key of branchOptions)
      if (current[key] !== next[key])
        line(t(`groupPolicy.${key}`), yesNo(current[key]), yesNo(next[key]));
  }
  if (next || 'default_branch' in fields)
    hints.push(t('groupPolicy.defaultsHint'));
  return { rows, hints };
}
