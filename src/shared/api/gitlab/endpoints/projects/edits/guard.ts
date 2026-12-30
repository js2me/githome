import { hashKey } from '@tanstack/query-core';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { Fields, Resource } from '../management';
import {
  blockedByDeletion,
  getManagementAccess,
  type ManagementAccess,
} from '../management-access';
import { knownTopics, verifyTopics } from '../topics/names';
import { dependentFeatures, featureField } from './features';
import { verifyChoices } from './options';
import { addPipelineDependencies, checkPipelineChanges } from './pipelines';

export async function verifyEdit(
  connection: GitLabConnection,
  original: Resource,
  current: Resource,
  fields: Fields,
  signal: AbortSignal,
  previous?: ManagementAccess,
) {
  // Only inspect values used by this write. Changes on unrelated settings
  // need not invalidate an otherwise safe partial update.
  const checked = new Set(Object.keys(fields));
  if (checked.has('topics')) {
    if (original.kind !== 'projects' || !knownTopics(original.topics))
      throw new LocalizedError('projectTopics.invalid');
    verifyTopics(fields.topics, original.topics);
  }
  verifyChoices(original, fields);
  const pipelineEdit = checkPipelineChanges(original, fields);
  addPipelineDependencies(fields, checked);
  if (original.kind === 'groups') {
    for (const related of [
      [
        'require_two_factor_authentication',
        'two_factor_grace_period',
        'require_two_factor_authentication_from_ancestor',
      ],
      ['default_branch', 'default_branch_protection_defaults'],
      ['require_sha_for_merge', 'lock_require_sha_for_merge'],
    ])
      if (related.some((field) => checked.has(field)))
        for (const field of related) checked.add(field);
  }
  const codeFields = [
    'repository_access_level',
    ...dependentFeatures.map(featureField),
  ];
  if (codeFields.some((field) => checked.has(field))) {
    for (const field of codeFields) checked.add(field);
  }
  if (checked.has('visibility')) checked.add('pages_access_level');
  if ([...checked].some((key) => key.endsWith('_access_level')))
    checked.add('visibility');
  for (const key of checked) {
    const prop = key as keyof Resource;
    if (
      hashKey([current[prop]]) !== hashKey([original[prop]]) ||
      prop in current !== prop in original
    ) {
      throw new LocalizedError('management.editConflict');
    }
  }
  const access = await getManagementAccess(connection, current, signal);
  signal.throwIfAborted();
  if (access.parentDeletion)
    throw new LocalizedError('management.parentDeletion');
  const lost = (key: 'edit' | 'rename' | 'visibility') =>
    access[key] === false || (previous?.[key] === true && access[key] !== true);
  if (
    blockedByDeletion(access) ||
    lost('edit') ||
    ((pipelineEdit || checked.has('topics')) && access.edit !== true) ||
    ('path' in fields && lost('rename')) ||
    ('visibility' in fields && lost('visibility'))
  ) {
    throw new LocalizedError('management.editAccessChanged');
  }
}
