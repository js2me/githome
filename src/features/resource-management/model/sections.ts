import {
  needsConfirmation,
  type Operation,
  operations,
  type Resource,
} from '@/shared/api/gitlab/endpoints/projects/management';
import {
  type ManagementAccess,
  mayPurge,
} from '@/shared/api/gitlab/endpoints/projects/management-access';
import {
  accessChecks,
  automationChecks,
  projectChecks,
  templates,
} from './fields';

export type Creation =
  | 'createProject'
  | 'createGroup'
  | 'importProject'
  | 'importGroup';
export type Choice = Operation | Creation | 'export' | 'mirrors' | 'pull';
export type Section =
  | 'edit'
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
    case 'actions':
    case 'danger':
      return;
    case 'merge':
    case 'access':
    case 'automation':
    case 'templates':
      return 'edit';
    default:
      return panel;
  }
}

export function sections(
  resource: Resource,
  access: ManagementAccess = {},
): Section[] {
  const list: Section[] = [];
  const available = choices(resource, access);
  if (available.includes('edit')) {
    list.push('edit');
    if (
      resource.merge_method ||
      resource.squash_option ||
      projectChecks.some((key) => resource[key] != null)
    )
      list.push('merge');
    if (
      resource.project_creation_level ||
      resource.subgroup_creation_level ||
      accessChecks.some((key) => resource[key] != null)
    )
      list.push('access');
    if (
      'ci_config_path' in resource ||
      automationChecks.some((key) => resource[key] != null)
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
    if (available.some((choice) => sectionFor(choice) === section))
      list.push(section);
  return list;
}
