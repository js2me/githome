import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  fetchGitlabJson,
  gitlabDelete,
  gitlabPost,
  gitlabPut,
} from '../../client';
import type { GitLabVisibility } from '../../data-contracts';
import {
  type Destination,
  requiresParent,
  verifyDestination,
} from './destinations/api';
import { transferResource } from './destinations/transfer';
import type { ProjectFeatureAccess } from './edits/features';
import type { BranchDefaults, GroupSettings } from './edits/group';
import { verifyEdit } from './edits/guard';
import type { PipelineSettings } from './edits/pipelines';
import { createFork } from './forks/create';
import {
  blockedByDeletion,
  getManagementAccess,
  type ManagementAccess,
  mayPurge,
} from './management-access';
import { verifyTopics } from './topics/names';

export type ResourceKind = 'projects' | 'groups';
export type Resource = ProjectFeatureAccess &
  PipelineSettings &
  GroupSettings & {
    id: number;
    kind: ResourceKind;
    fullPath: string;
    name: string;
    path: string;
    description: string;
    avatar_url?: string | null;
    visibility: GitLabVisibility;
    default_branch?: string | null;
    import_status?: string;
    forks_count?: number;
    parent_id?: number | null;
    archived?: boolean;
    pending: boolean;
    deletionMark?: string;
    canPurge?: boolean;
    resolve_outdated_diff_discussions?: boolean;
    autoclose_referenced_issues?: boolean;
    request_access_enabled?: boolean;
    emails_enabled?: boolean;
    lfs_enabled?: boolean;
    auto_devops_enabled?: boolean;
    group_runners_enabled?: boolean;
    shared_runners_enabled?: boolean;
    keep_latest_artifact?: boolean;
    mentions_disabled?: boolean;
    prevent_forking_outside_group?: boolean;
    share_with_group_lock?: boolean;
    ci_config_path?: string | null;
    merge_commit_template?: string | null;
    squash_commit_template?: string | null;
    issue_branch_template?: string | null;
    merge_requests_template?: string | null;
    issues_template?: string | null;

    topics?: string[];
    merge_method?: 'merge' | 'rebase_merge' | 'ff';
    squash_option?: 'never' | 'always' | 'default_on' | 'default_off';
    remove_source_branch_after_merge?: boolean;
    only_allow_merge_if_pipeline_succeeds?: boolean;
    only_allow_merge_if_all_discussions_are_resolved?: boolean;
    only_allow_merge_if_all_status_checks_passed?: boolean;
    project_creation_level?:
      | 'developer'
      | 'maintainer'
      | 'noone'
      | 'administrator';
    subgroup_creation_level?: 'owner' | 'maintainer';
  };
interface ResponseData extends Omit<Resource, 'kind' | 'fullPath' | 'pending'> {
  path_with_namespace?: string;
  full_path?: string;
  marked_for_deletion_on?: string | null;
  marked_for_deletion_at?: string | null;
}

function normalize(kind: ResourceKind, data: ResponseData): Resource {
  const fullPath =
    kind === 'projects' ? data.path_with_namespace : data.full_path;
  if (!Number.isSafeInteger(data.id) || data.id < 1 || !fullPath)
    throw new LocalizedError('gitlab.missingIdInTheGitlabResponse');
  const deletionMark =
    data.marked_for_deletion_on || data.marked_for_deletion_at || undefined;
  return {
    ...data,
    kind,
    fullPath,
    description: data.description ?? '',
    pending: !!deletionMark,
    deletionMark,
    canPurge: false,
  };
}
export async function getResource(
  connection: GitLabConnection,
  kind: ResourceKind,
  id: number | string,
  signal: AbortSignal,
) {
  const data = await fetchGitlabJson<ResponseData>(
    connection,
    `/${kind}/${encodeURIComponent(id)}`,
    {
      signal,
      cache: 'no-store',
      query: kind === 'groups' ? { with_projects: false } : undefined,
    },
  );
  const resource = normalize(kind, data);
  if (resource.pending) {
    const host = new URL(connection.gitlabUrl).hostname
      .toLowerCase()
      .replace(/\.$/, '');
    resource.canPurge =
      kind === 'groups'
        ? Number.isSafeInteger(data.parent_id) &&
          Number(data.parent_id) > 0 &&
          resource.fullPath.includes('/')
        : host !== 'gitlab.com' && !host.endsWith('.gitlab-dedicated.com');
  }
  return resource;
}

export type Operation =
  | 'createProject'
  | 'createGroup'
  | 'edit'
  | 'archive'
  | 'unarchive'
  | 'delete'
  | 'purge'
  | 'restore'
  | 'transfer'
  | 'fork'
  | 'star'
  | 'unstar';
export type Fields = Record<
  string,
  string | boolean | number | string[] | BranchDefaults | null
>;
export function operations(resource?: Resource): Operation[] {
  if (!resource) return ['createProject', 'createGroup'];
  if (resource.pending)
    return resource.canPurge && resource.deletionMark
      ? ['restore', 'purge']
      : ['restore'];
  const extra: Operation[] =
    resource.kind === 'projects'
      ? ['fork', 'star', 'unstar']
      : resource.archived
        ? []
        : ['createProject', 'createGroup'];
  return resource.archived
    ? ['unarchive', ...extra, 'delete']
    : ['edit', ...extra, 'archive', 'transfer', 'delete'];
}
export function needsConfirmation(action: string) {
  return (
    action === 'delete' ||
    action === 'purge' ||
    action === 'archive' ||
    action === 'transfer'
  );
}

async function createResource(
  connection: GitLabConnection,
  kind: ResourceKind,
  fields: Fields,
  destination: Destination | 'top' | undefined,
  signal: AbortSignal,
) {
  if ('topics' in fields) {
    if (kind !== 'projects') throw new LocalizedError('projectTopics.invalid');
    verifyTopics(fields.topics);
  }
  if (
    destination === 'top' ||
    (kind === 'groups' && requiresParent(connection) && !destination)
  )
    throw new LocalizedError('management.invalidId');
  await verifyDestination(
    connection,
    kind === 'groups' ? fields.parent_id : fields.namespace_id,
    destination,
    signal,
  );
  signal.throwIfAborted();
  return normalize(
    kind,
    await gitlabPost<ResponseData>(connection, `/${kind}`, fields, signal),
  );
}

async function scheduleDeletion(
  connection: GitLabConnection,
  resource: Resource,
  signal: AbortSignal,
) {
  const { kind, id, fullPath } = resource;
  // If the parent was scheduled while the confirmation was open, GitLab
  // accepts DELETE with 202 but does not schedule the child independently.
  if (fullPath.includes('/')) {
    const access = await getManagementAccess(connection, resource, signal);
    signal.throwIfAborted();
    if (access.parentDeletion)
      throw new LocalizedError('management.parentDeletion');
    if (blockedByDeletion(access) || access.delete === false)
      throw new LocalizedError('management.changed');
  }
  await gitlabDelete(connection, `/${kind}/${id}`, signal);
}

export async function manageResource(
  connection: GitLabConnection,
  resource: Resource | undefined,
  action: Operation,
  fields: Fields,
  confirmation: string,
  signal: AbortSignal,
  destination?: Destination | 'top',
  previousAccess?: ManagementAccess,
) {
  if (!operations(resource).includes(action))
    throw new LocalizedError('management.changed');
  if (action === 'createProject' || action === 'createGroup')
    return createResource(
      connection,
      action === 'createProject' ? 'projects' : 'groups',
      fields,
      destination,
      signal,
    );
  if (!resource) throw new LocalizedError('management.changed');
  const { kind, id, fullPath } = resource;
  const path = `/${kind}/${id}`;
  if (needsConfirmation(action) || action === 'restore' || action === 'edit') {
    if (needsConfirmation(action) && confirmation !== fullPath)
      throw new LocalizedError('management.changed');
    const latest = await getResource(connection, kind, id, signal);
    signal.throwIfAborted();
    if (
      latest.id !== id ||
      latest.fullPath !== fullPath ||
      latest.deletionMark !== resource.deletionMark ||
      (destination === 'top' && latest.parent_id !== resource.parent_id) ||
      !operations(latest).includes(action)
    )
      throw new LocalizedError('management.changed');
    if (action === 'edit') {
      await verifyEdit(
        connection,
        resource,
        latest,
        fields,
        signal,
        previousAccess,
      );
      signal.throwIfAborted();
    }
  }
  switch (action) {
    case 'purge': {
      const access = await getManagementAccess(connection, resource, signal);
      signal.throwIfAborted();
      if (!mayPurge(access)) throw new LocalizedError('management.changed');
      const query = new URLSearchParams({
        permanently_remove: 'true',
        full_path: fullPath,
      });
      await gitlabDelete(connection, `${path}?${query}`, signal);
      return;
    }
    case 'delete':
      return scheduleDeletion(connection, resource, signal);
    case 'restore': {
      const restored = await gitlabPost<ResponseData | undefined>(
        connection,
        `${path}/restore`,
        {},
        signal,
      );
      if (
        restored?.id === id &&
        (kind === 'projects'
          ? restored.path_with_namespace
          : restored.full_path)
      )
        return normalize(kind, restored);
      return;
    }
    case 'edit': {
      const updated = normalize(
        kind,
        await gitlabPut<ResponseData>(connection, path, fields, signal),
      );
      if (updated.id !== id) throw new LocalizedError('management.changed');
      return updated;
    }
    case 'transfer':
      return transferResource(
        connection,
        resource,
        fields,
        destination,
        signal,
      );
    case 'fork':
      if (destination === 'top')
        throw new LocalizedError('management.invalidId');
      await verifyDestination(
        connection,
        fields.namespace_id,
        destination,
        signal,
      );
      signal.throwIfAborted();
      return normalize(
        kind,
        await createFork(connection, resource, fields, destination, signal),
      );
    default:
      await gitlabPost(connection, `${path}/${action}`, {}, signal);
  }
}
