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
  'allow_merge_on_skipped_pipeline',
  'automatic_rebase_enabled',
  'resolve_outdated_diff_discussions',
  'autoclose_referenced_issues',
] as const;

export const accessChecks = [
  'request_access_enabled',
  'emails_enabled',
  'lfs_enabled',
  'mentions_disabled',
  'prevent_forking_outside_group',
  'share_with_group_lock',
] as const;

export const automationChecks = [
  'auto_devops_enabled',
  'group_runners_enabled',
  'shared_runners_enabled',
  'keep_latest_artifact',
] as const;

export const templates = [
  'merge_commit_template',
  'squash_commit_template',
  'issue_branch_template',
  'merge_requests_template',
  'issues_template',
] as const;

function destinationId(value: string, required: boolean) {
  const target = Number(value);
  if (
    (value || required) &&
    (!/^\d+$/.test(value) || !Number.isSafeInteger(target) || target < 1)
  )
    throw new LocalizedError('management.invalidId');
  return target;
}

function transferFields(
  resource: Resource | undefined,
  value: string,
  promote: boolean,
): Fields {
  if (promote) {
    if (resource?.kind !== 'groups' || !resource.parent_id || value)
      throw new LocalizedError('management.invalidId');
    return {};
  }
  const target = destinationId(value, true);
  return resource?.kind === 'groups'
    ? { group_id: target }
    : { namespace: target };
}

export function buildFields(
  action: Operation,
  resource: Resource | undefined,
  form: FormData,
): Fields {
  const value = (field: string) => String(form.get(field) ?? '').trim();
  if (action === 'transfer')
    return transferFields(resource, value('target'), form.has('promote'));
  const target = destinationId(value('target'), false);
  if (action === 'purge' && !form.has('purgeAcknowledged'))
    throw new LocalizedError('management.purgeAcknowledged');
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
    visibility:
      action === 'edit' && !form.has('visibility')
        ? resource!.visibility
        : value('visibility'),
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
  for (const check of [...projectChecks, ...accessChecks, ...automationChecks])
    if (resource[check] != null) fields[check] = form.has(check);
  for (const key of ['ci_config_path', ...templates] as const) {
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

const transliteration: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'yo',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
};

export function suggestedPath(name: string) {
  return name
    .toLowerCase()
    .replace(/[а-яё]/g, (letter) => transliteration[letter])
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9_]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
