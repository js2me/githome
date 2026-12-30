import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { GitLabGraphqlError, gitlabGraphql } from '../../client';
import type { Resource, ResourceKind } from './management';

export interface ManagementAccess {
  edit?: boolean;
  rename?: boolean;
  visibility?: boolean;
  transfer?: boolean;
  archive?: boolean;
  delete?: boolean;
  mirrors?: boolean;
  pushRules?: boolean;
  planning?: boolean;
  fork?: boolean;
  createProject?: boolean;
  createGroup?: boolean;
  starred?: boolean;
  selfDeletionScheduled?: boolean;
  deletionInProgress?: boolean;
  parentDeletion?: boolean;
  deletionDate?: string;
}

export function blockedByDeletion(access?: ManagementAccess) {
  return !!(
    access?.parentDeletion ||
    access?.selfDeletionScheduled ||
    access?.deletionInProgress
  );
}

export function mayPurge(access: ManagementAccess) {
  return (
    access.delete === true &&
    !access.parentDeletion &&
    access.selfDeletionScheduled === true &&
    access.deletionInProgress === false
  );
}

type AccessResponse = {
  subject?: {
    id: string;
    markedForDeletion?: boolean | null;
    isSelfDeletionScheduled?: boolean;
    isSelfDeletionInProgress?: boolean;
    permanentDeletionDate?: string | null;
    userPermissions?: ManagementAccess & { administrator?: boolean };
    subgroupCreationLevel?: string | null;
    maxAccessLevel?: { integerValue?: number | null } | null;
  } | null;
  currentUser?: {
    starredProjects?: {
      nodes?: { id: string }[];
      pageInfo?: { hasNextPage: boolean };
    } | null;
  } | null;
};

const permissions = (
  kind: ResourceKind,
  extended: boolean,
  deletion: string,
) => {
  return kind === 'projects'
    ? `query ProjectManagement($path: ID!${extended ? ', $name: String!' : ''}) {
        subject: project(fullPath: $path) {
          id
          ${deletion}
          ${extended ? 'maxAccessLevel { integerValue }' : ''}
          userPermissions {
            edit: adminProject rename: renameProject visibility: changeVisibilityLevel
            transfer: changeNamespace delete: removeProject archive: archiveProject fork: forkProject
            ${extended ? 'mirrors: adminRemoteMirror administrator: adminAllResources' : ''}
          }
        }
        ${extended ? 'currentUser { starredProjects(first: 100, search: $name) { nodes { id } pageInfo { hasNextPage } } }' : ''}
      }`
    : `query GroupManagement($path: ID!) {
        subject: group(fullPath: $path) {
          id
          ${deletion}
          ${extended ? 'subgroupCreationLevel maxAccessLevel { integerValue }' : ''}
          userPermissions {
            edit: changeGroup delete: removeGroup createProject: createProjects
            ${extended ? 'archive: archiveGroup administrator: adminAllResources' : ''}
          }
        }
      }`;
};

function readDeletionStatus(
  subject: NonNullable<AccessResponse['subject']>,
  pending: boolean | undefined,
  grants: ManagementAccess,
) {
  if (
    pending ||
    subject.markedForDeletion ||
    subject.isSelfDeletionInProgress ||
    subject.isSelfDeletionScheduled
  ) {
    grants.selfDeletionScheduled = subject.isSelfDeletionScheduled;
    grants.deletionInProgress = subject.isSelfDeletionInProgress;
    if (
      subject.markedForDeletion &&
      !subject.isSelfDeletionInProgress &&
      (subject.isSelfDeletionScheduled === false ||
        (subject.isSelfDeletionScheduled == null && !pending))
    )
      grants.parentDeletion = true;
    if (subject.isSelfDeletionScheduled && subject.permanentDeletionDate)
      grants.deletionDate = subject.permanentDeletionDate;
  }
}

export async function getManagementAccess(
  connection: GitLabConnection,
  resource: Pick<Resource, 'id' | 'kind' | 'fullPath' | 'name'> & {
    pending?: boolean;
  },
  signal: AbortSignal,
): Promise<ManagementAccess> {
  const { kind, fullPath, name, id } = resource;
  const project = kind === 'projects';
  // REST only exposes a resource's own deletion mark. The GraphQL hierarchy
  // flag also covers projects and subgroups inside a scheduled group.
  const deletionFields = [
    'markedForDeletion',
    'isSelfDeletionScheduled',
    'isSelfDeletionInProgress',
    ...(resource.pending ? ['permanentDeletionDate'] : []),
  ];
  const load = (extended: boolean, fields: string[]) =>
    gitlabGraphql<AccessResponse>(
      connection,
      permissions(kind, extended, fields.join(' ')),
      project && extended ? { path: fullPath, name } : { path: fullPath },
      signal,
    );
  // Project hierarchy status arrived before the self-deletion fields. Keep
  // supported fields when an older GitLab names the missing ones.
  const data = await load(true, deletionFields)
    .catch((error) => {
      signal.throwIfAborted();
      if (error instanceof GitLabGraphqlError) {
        const unknown = error.errors
          .filter((e) => e.extensions?.code === 'undefinedField')
          .map((e) => e.extensions?.fieldName);
        if (unknown.length) {
          if (unknown.includes(undefined)) return load(false, []);
          return load(
            unknown.every((field) => !!field && deletionFields.includes(field)),
            deletionFields.filter((field) => !unknown.includes(field)),
          );
        }
      }
      throw error;
    })
    .catch(() => {
      signal.throwIfAborted();
      return undefined;
    });
  const subject = data?.subject;
  if (!subject) return {};
  if (subject.id !== `gid://gitlab/${project ? 'Project' : 'Group'}/${id}`)
    throw new LocalizedError('management.changed');

  const { administrator, ...grants } = subject.userPermissions ?? {};
  // Browsing labels, milestones and badges does not require settings access.
  if (subject.markedForDeletion === false) grants.planning = true;
  if (
    administrator ||
    [40, 50].includes(subject.maxAccessLevel?.integerValue ?? 0)
  )
    grants.pushRules = true;
  readDeletionStatus(subject, resource.pending, grants);
  if (project) {
    const starred = data?.currentUser?.starredProjects;
    if (starred?.nodes?.some((node) => node.id === subject.id))
      grants.starred = true;
    else if (starred?.nodes && starred.pageInfo?.hasNextPage === false)
      grants.starred = false;
  } else {
    const level = subject.maxAccessLevel?.integerValue;
    const threshold = subject.subgroupCreationLevel?.toLowerCase();
    if (administrator || grants.edit) grants.createGroup = true;
    else if (
      level != null &&
      (threshold === 'owner' || threshold === 'maintainer')
    )
      grants.createGroup = level >= (threshold === 'owner' ? 50 : 40);
    grants.transfer = grants.edit;
  }
  return grants;
}
