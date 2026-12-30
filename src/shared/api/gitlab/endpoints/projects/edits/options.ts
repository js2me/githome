import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { Fields, Resource } from '../management';

export const selectOptions = {
  merge_method: ['merge', 'rebase_merge', 'ff'],
  squash_option: ['never', 'default_off', 'default_on', 'always'],
  project_creation_level: ['developer', 'maintainer', 'noone', 'administrator'],
  subgroup_creation_level: ['maintainer', 'owner'],
} as const;

type OptionName = keyof typeof selectOptions;
export const choiceNames = Object.keys(selectOptions) as OptionName[];

export function supportsChoice(
  resource: Resource,
  key: OptionName,
  value: unknown = resource[key],
) {
  const group =
    key === 'project_creation_level' || key === 'subgroup_creation_level';
  if ((resource.kind === 'groups') !== group) return false;
  // Newer instances may return extra roles. Never let the browser select
  // the first option for one of those and persist it on an unrelated edit.
  const options: readonly unknown[] = selectOptions[key];
  return (
    options.includes(resource[key]) &&
    options.includes(value) &&
    (value !== 'administrator' || resource[key] === 'administrator')
  );
}

export function verifyChoices(resource: Resource, fields: Fields) {
  for (const key of choiceNames)
    if (key in fields && !supportsChoice(resource, key, fields[key]))
      throw new LocalizedError('management.changed');
}
