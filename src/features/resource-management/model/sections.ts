import {
  hasGroupAccess,
  hasGroupBranchDefaults,
  isTopGroup,
} from '@/shared/api/gitlab/endpoints/projects/edits/group';
import { supportsChoice } from '@/shared/api/gitlab/endpoints/projects/edits/options';
import {
  needsConfirmation,
  type Operation,
  operations,
  type Resource,
} from '@/shared/api/gitlab/endpoints/projects/management';
import {
  blockedByDeletion,
  type ManagementAccess,
  mayPurge,
} from '@/shared/api/gitlab/endpoints/projects/management-access';
import { presentFeatures } from './features/access';
import {
  accessChecks,
  automationChecks,
  hasToggle,
  projectChecks,
  templates,
} from './features/fields';

export type Creation =
  | 'createProject'
  | 'createGroup'
  | 'importProject'
  | 'importGroup';
export type Choice = Operation | Creation | 'export' | 'mirrors' | 'pull';
export type Section =
  | 'edit'
  | 'avatar'
  | 'branchDefaults'
  | 'groupProtection'
  | 'merge'
  | 'access'
  | 'automation'
  | 'templates'
  | 'actions'
  | 'export'
  | 'mirrors'
  | 'pull'
  | 'danger';
export type Panel = Section | Choice;

export function showDeployKeys(
  resource: Resource | undefined,
  access: ManagementAccess,
) {
  return (
    resource?.kind === 'projects' &&
    !resource.archived &&
    !resource.pending &&
    !blockedByDeletion(access) &&
    access.edit === true
  );
}

export function showPlanning(
  resource: Resource | undefined,
  access: ManagementAccess,
) {
  return (
    !!resource &&
    !resource.archived &&
    !resource.pending &&
    !blockedByDeletion(access) &&
    access.planning === true
  );
}

export function showPushRules(
  resource: Resource | undefined,
  access: ManagementAccess,
) {
  return (
    !!resource &&
    !resource.pending &&
    !resource.archived &&
    !blockedByDeletion(access) &&
    access.pushRules === true
  );
}

export function showWebhooks(
  resource: Resource | undefined,
  access: ManagementAccess,
) {
  return (
    !!resource &&
    !resource.pending &&
    !resource.archived &&
    !blockedByDeletion(access) &&
    (access.edit === true ||
      (resource.kind === 'projects' && access.pushRules === true))
  );
}

export function allowed(choice: Choice, access: ManagementAccess) {
  switch (choice) {
    case 'importProject':
      return access.createProject !== false;
    case 'importGroup':
      return access.createGroup !== false;
    case 'star':
      return access.starred !== true;
    case 'unstar':
      return access.starred !== false;
    case 'export':
      return access.edit !== false;
    case 'mirrors':
    case 'pull':
      return (access.mirrors ?? access.edit) !== false;
    case 'unarchive':
      return access.archive !== false;
    case 'restore':
      return (
        access.delete !== false &&
        access.selfDeletionScheduled !== false &&
        !access.deletionInProgress
      );
    case 'purge':
      return mayPurge(access);
    default:
      return access[choice] !== false;
  }
}

export function choices(
  resource?: Resource,
  access: ManagementAccess = {},
): Choice[] {
  if (
    access.parentDeletion ||
    access.deletionInProgress ||
    (!resource?.pending && access.selfDeletionScheduled)
  )
    return [];
  const list: Choice[] = operations(resource);
  if (
    !resource ||
    (resource.kind === 'groups' && !resource.pending && !resource.archived)
  )
    list.push('importProject', 'importGroup');
  if (resource && !resource.pending) {
    list.push('export');
    if (resource.kind === 'projects' && !resource.archived)
      list.push('mirrors', 'pull');
  }
  return list.filter((choice) => allowed(choice, access));
}

export function sectionFor(panel: Panel): Section {
  switch (panel) {
    case 'avatar':
    case 'groupProtection':
    case 'branchDefaults':
    case 'merge':
    case 'access':
    case 'automation':
    case 'templates':
    case 'edit':
    case 'export':
    case 'mirrors':
    case 'pull':
    case 'danger':
      return panel;
    default:
      return needsConfirmation(panel) ? 'danger' : 'actions';
  }
}

export function actionFor(panel: Panel): Choice | undefined {
  switch (panel) {
    case 'avatar':
    case 'groupProtection':
    case 'actions':
    case 'danger':
      return;
    case 'branchDefaults':
    case 'merge':
    case 'access':
    case 'automation':
    case 'templates':
      return 'edit';
    default:
      return panel;
  }
}

function hasResourceTools(resource: Resource, access: ManagementAccess) {
  return (
    showPushRules(resource, access) ||
    showDeployKeys(resource, access) ||
    showPlanning(resource, access) ||
    showWebhooks(resource, access)
  );
}

export function sections(
  resource: Resource,
  access: ManagementAccess = {},
): Section[] {
  const list: Section[] = [];
  const available = choices(resource, access);
  if (available.includes('edit')) {
    list.push('edit');
    if (access.edit === true && resource.avatar_url !== undefined)
      list.push('avatar');
    if (hasGroupBranchDefaults(resource)) list.push('branchDefaults');
    if (access.edit === true && isTopGroup(resource))
      list.push('groupProtection');
    if (
      (access.edit === true &&
        (resource.kind === 'projects' || isTopGroup(resource))) ||
      supportsChoice(resource, 'merge_method') ||
      supportsChoice(resource, 'squash_option') ||
      (resource.kind === 'groups' &&
        (resource.require_sha_for_merge != null ||
          resource.lock_require_sha_for_merge != null)) ||
      projectChecks.some((key) => hasToggle(resource, key, access.edit))
    )
      list.push('merge');
    if (
      supportsChoice(resource, 'project_creation_level') ||
      supportsChoice(resource, 'subgroup_creation_level') ||
      hasGroupAccess(resource) ||
      presentFeatures(resource).length ||
      accessChecks.some((key) => hasToggle(resource, key, access.edit))
    )
      list.push('access');
    if (
      'ci_config_path' in resource ||
      (resource.kind === 'groups' && resource.shared_runners_setting) ||
      automationChecks.some((key) => hasToggle(resource, key, access.edit))
    )
      list.push('automation');
    if (templates.some((key) => key in resource)) list.push('templates');
  }
  for (const section of [
    'actions',
    'export',
    'mirrors',
    'pull',
    'danger',
  ] as const)
    if (
      (section === 'actions' && hasResourceTools(resource, access)) ||
      available.some((choice) => sectionFor(choice) === section)
    )
      list.push(section);
  return list;
}
