import type {
  Fields,
  Operation,
  Resource,
} from '@/shared/api/gitlab/endpoints/projects/management';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';

export const projectChecks = [
  'remove_source_branch_after_merge',
  'only_allow_merge_if_pipeline_succeeds',
  'only_allow_merge_if_all_discussions_are_resolved',
] as const;

export const extraChecks = [
  'allow_merge_on_skipped_pipeline',
  'automatic_rebase_enabled',
  'resolve_outdated_diff_discussions',
  'autoclose_referenced_issues',
  'request_access_enabled',
  'emails_enabled',
  'lfs_enabled',
  'auto_devops_enabled',
  'group_runners_enabled',
  'shared_runners_enabled',
  'keep_latest_artifact',
  'mentions_disabled',
  'prevent_forking_outside_group',
  'share_with_group_lock',
] as const;
export const templates = [
  'ci_config_path',
  'merge_commit_template',
  'squash_commit_template',
  'issue_branch_template',
  'merge_requests_template',
  'issues_template',
] as const;

export function buildFields(
  action: Operation,
  resource: Resource | undefined,
  form: FormData,
): Fields {
  const value = (field: string) => String(form.get(field) ?? '').trim();
  const target = Number(value('target'));
  if (
    (value('target') || action === 'transfer' || action === 'openGroup') &&
    (!Number.isSafeInteger(target) || target < 1)
  )
    throw new LocalizedError('management.invalidId');
  if (action === 'openGroup') return { group_id: target };
  if (action === 'transfer')
    return resource?.kind === 'groups'
      ? { group_id: target }
      : { namespace: target };
  if (!['edit', 'createGroup', 'createProject', 'fork'].includes(action))
    return {};
  const name = value('name'),
    path = value('path');
  if (!name || !path || path.includes('/'))
    throw new LocalizedError('management.invalidPath');
  const fields: Fields = {
    name,
    path,
    description: String(form.get('description') ?? ''),
    visibility: value('visibility'),
  };
  if (action !== 'edit') {
    if (target)
      fields[action === 'createGroup' ? 'parent_id' : 'namespace_id'] = target;
    if (action === 'createProject')
      fields.initialize_with_readme = form.has('readme');
    if (action === 'fork' && value('branches'))
      fields.branches = value('branches');
  }
  if (
    value('default_branch') &&
    (action === 'edit' || fields.initialize_with_readme)
  )
    fields.default_branch = value('default_branch');
  if (action === 'edit' && resource)
    return changedFields(resource, fields, form);
  return fields;
}

function changedFields(
  resource: Resource,
  fields: Fields,
  form: FormData,
): Fields {
  const value = (field: string) => String(form.get(field) ?? '').trim();
  for (const field of [
    'merge_method',
    'squash_option',
    'project_creation_level',
    'subgroup_creation_level',
  ] as const)
    if (form.has(field) && resource[field]) fields[field] = value(field);
  if (form.has('topics'))
    fields.topics = value('topics')
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
  for (const check of [...projectChecks, ...extraChecks])
    if (resource[check] != null) fields[check] = form.has(check);
  for (const key of templates) {
    if (!form.has(key)) continue;
    const text = String(form.get(key));
    if (text !== (resource[key] ?? '')) fields[key] = text;
  }
  for (const key of Object.keys(fields))
    if (
      JSON.stringify(fields[key]) ===
      JSON.stringify(resource[key as keyof Resource])
    )
      delete fields[key];
  if (!Object.keys(fields).length)
    throw new LocalizedError('management.unchanged');
  return fields;
}
