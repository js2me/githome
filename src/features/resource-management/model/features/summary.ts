import { hashKey } from '@tanstack/query-core';
import type {
  Fields,
  Resource,
} from '@/shared/api/gitlab/endpoints/projects/management';
import {
  addedTopics,
  knownTopics,
  sameTopics,
} from '@/shared/api/gitlab/endpoints/projects/topics/names';
import { t } from '@/shared/lib/i18n';
import {
  accessChecks,
  automationChecks,
  projectChecks,
  templates,
} from './fields';
import { groupToggles, type PolicyRow } from './group';

const toggles = [
  ...projectChecks,
  ...accessChecks,
  ...automationChecks,
] as const;
const policyKeys = new Set([
  'topics',
  'path',
  'visibility',
  'default_branch',
  'default_branch_protection_defaults',
  'enabled_git_access_protocol',
  'shared_runners_setting',
  'two_factor_grace_period',
  'project_creation_level',
  'subgroup_creation_level',
  'merge_method',
  'squash_option',
  'ci_config_path',
  'merge_train_enforcement',
  'max_pipelines_per_merge_train',
  ...groupToggles,
  ...toggles,
]);

const role = (value: unknown) => {
  switch (value) {
    case 'developer':
    case 'maintainer':
      return `${t(`team.${value}`)}+`;
    case 'owner':
      return t('team.owner');
    case 'noone':
      return t('management.nobody');
    case 'administrator':
      return t('management.administrator');
    default:
      return display(value);
  }
};
const display = (value: unknown) =>
  Array.isArray(value) ? value.join(', ') || '—' : String(value ?? '') || '—';
const yesNo = (value: unknown) =>
  typeof value === 'boolean'
    ? t(value ? 'protection.yes' : 'protection.no')
    : '—';
function method(value: unknown) {
  if (value === 'merge') return 'Merge commit';
  if (value === 'rebase_merge') return 'Merge commit · semi-linear';
  return value === 'ff' ? 'Fast-forward' : display(value);
}
function option(value: unknown) {
  switch (value) {
    case 'default_on':
    case 'default_off':
    case 'always':
    case 'never':
    case 'allow_bypass':
    case 'enforce_for_all_users':
    case 'enforce_with_owner_override':
      return t(`management.${value}`);
    default:
      return display(value);
  }
}

// A single form can save settings from several tabs. Always show the full
// change set if a policy, pipeline, URL or merge setting needs confirmation.
export function summarizeChanges(
  resource: Resource,
  fields: Fields,
  rows: PolicyRow[],
  hints: string[],
) {
  const add = (
    key: keyof Resource,
    label: string,
    format: (value: unknown) => string = display,
  ) => {
    if (!(key in fields) || hashKey([resource[key]]) === hashKey([fields[key]]))
      return;
    rows.push({
      label,
      before: format(resource[key]),
      after: format(fields[key]),
    });
  };
  add('path', t('group.path'));
  if ('path' in fields) hints.push(t('management.pathWarning'));
  add('project_creation_level', t('management.createProjects'), role);
  add('subgroup_creation_level', t('management.createSubgroups'), role);
  if (resource.kind === 'projects')
    add('default_branch', t('analytics.defaultBranch'));
  add('merge_method', t('management.method'), method);
  add('squash_option', t('management.squash'), option);
  for (const key of toggles) add(key, t(`management.${key}`), yesNo);
  add(
    'merge_train_enforcement',
    t('management.merge_train_enforcement'),
    option,
  );
  add(
    'max_pipelines_per_merge_train',
    t('management.max_pipelines_per_merge_train'),
    (value) => (value == null ? t('management.serverDefault') : display(value)),
  );
  add('ci_config_path', t('management.ci_config_path'));
  if (fields.ci_allow_fork_pipelines_to_run_in_parent_project === true)
    hints.push(t('management.forkPipelinesRisk'));
  if (fields.protect_merge_request_pipelines === true)
    hints.push(t('management.protectedPipelinesRisk'));
  add('topics', t('management.topics'));
  if (
    knownTopics(fields.topics) &&
    addedTopics(resource.topics ?? [], fields.topics).length
  )
    hints.push(t('projectTopics.public'));
  if (!rows.length) return;
  add('name', t('group.name'));
  add('description', t('group.description'));
  for (const key of templates) add(key, t(`management.${key}`));
}

// Some editions respond with HTTP 200 but omit or ignore a policy field.
export function unconfirmedSettings(saved: Resource, fields: Fields): Fields {
  return Object.fromEntries(
    Object.entries(fields).filter(([key, value]) => {
      if (!policyKeys.has(key) && !key.endsWith('_access_level')) return false;
      if (
        !Object.hasOwn(saved, key) ||
        saved[key as keyof Resource] === undefined
      )
        return true;
      const current = saved[key as keyof Resource];
      if (key === 'topics') return !sameTopics(current, value);
      if (
        (key === 'default_branch' || key === 'ci_config_path') &&
        value === '' &&
        current === null
      )
        return false;
      return hashKey([value]) !== hashKey([current]);
    }),
  );
}
