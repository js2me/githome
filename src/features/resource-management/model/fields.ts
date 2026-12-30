import type { GitLabVisibility } from '@/shared/api/gitlab/data-contracts';
import {
  choiceNames,
  supportsChoice,
  verifyChoices,
} from '@/shared/api/gitlab/endpoints/projects/edits/options';
import {
  checkPipelineChanges,
  isPipelineField,
  preserveTrainChoices,
  supportsPipelineField,
  trainLimit,
} from '@/shared/api/gitlab/endpoints/projects/edits/pipelines';
import type {
  Fields,
  Operation,
  Resource,
} from '@/shared/api/gitlab/endpoints/projects/management';
import {
  sameTopics,
  topicNames,
  verifyTopics,
} from '@/shared/api/gitlab/endpoints/projects/topics/names';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { changedAccess } from './features/access';
import {
  accessChecks,
  automationChecks,
  projectChecks,
  templates,
} from './features/fields';
import { changedGroupSettings } from './features/group';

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

function forkOptions(form: FormData): Fields {
  const branch = String(form.get('branches') ?? '').trim();
  const target = form.get('mr_default_target_self');
  return {
    ...(branch && { branches: branch }),
    ...((target === 'true' || target === 'false') && {
      mr_default_target_self: target === 'true',
    }),
  };
}

function selectedTopics(form: FormData, original: string[] = []) {
  const values = [
    String(form.get('topicValues') ?? ''),
    String(form.get('topics') ?? ''),
  ];
  if (values.some((value) => /[\r\n\0]/.test(value)))
    throw new LocalizedError('projectTopics.invalid');
  const names = topicNames(...values);
  verifyTopics(names, original);
  return names;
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
    if (action === 'createProject') {
      fields.initialize_with_readme = form.has('readme');
      const topics = selectedTopics(form);
      if (topics.length) fields.topics = topics;
    }
    if (action === 'fork') Object.assign(fields, forkOptions(form));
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

function readChecks(resource: Resource, fields: Fields, form: FormData) {
  const value = (field: string) => String(form.get(field) ?? '').trim();
  for (const check of [
    ...projectChecks,
    ...accessChecks,
    ...automationChecks,
  ]) {
    if (isPipelineField(check)) {
      // Disabled and unsupported fields must not be saved as unchecked.
      if (
        !form.has(`visible_${check}`) ||
        !supportsPipelineField(resource, check)
      )
        continue;
      if (resource[check] === null && !form.has(check)) continue;
      fields[check] = form.has(check);
    } else if (typeof resource[check] === 'boolean')
      fields[check] = form.has(check);
  }
  if (
    supportsPipelineField(resource, 'merge_train_enforcement') &&
    form.has('merge_train_enforcement')
  )
    fields.merge_train_enforcement = value('merge_train_enforcement');
  if (
    supportsPipelineField(resource, 'max_pipelines_per_merge_train') &&
    form.has('max_pipelines_per_merge_train')
  ) {
    const raw = value('max_pipelines_per_merge_train');
    const limit = raw === '' ? null : Number(raw);
    if ((raw && !/^\d+$/.test(raw)) || !trainLimit(limit))
      throw new LocalizedError('management.invalidTrainLimit');
    fields.max_pipelines_per_merge_train = limit;
  }
}

function changedFields(
  resource: Resource,
  fields: Fields,
  form: FormData,
): Fields {
  const value = (field: string) => String(form.get(field) ?? '').trim();
  for (const key of choiceNames)
    if (supportsChoice(resource, key) && form.has(key))
      fields[key] = value(key);
  verifyChoices(resource, fields);
  Object.assign(
    fields,
    changedAccess(resource, form, fields.visibility as GitLabVisibility),
    changedGroupSettings(resource, form),
  );
  if (resource.kind === 'projects' && form.has('topics')) {
    const names = selectedTopics(form, resource.topics);
    if (!sameTopics(resource.topics, names)) fields.topics = names;
  }
  readChecks(resource, fields, form);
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
  preserveTrainChoices(resource, fields);
  checkPipelineChanges(resource, fields);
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
