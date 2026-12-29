import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  fetchGitlabJson,
  gitlabDelete,
  gitlabPost,
  gitlabPut,
} from '../../client';
import type { GitLabVisibility } from '../../data-contracts';

export type ResourceKind = 'projects' | 'groups';
export type Resource = {
  id: number;
  kind: ResourceKind;
  fullPath: string;
  name: string;
  path: string;
  description: string;
  visibility: GitLabVisibility;
  default_branch?: string | null;
  archived?: boolean;
  pending: boolean;
  allow_merge_on_skipped_pipeline?: boolean;
  automatic_rebase_enabled?: boolean;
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
  project_creation_level?: 'developer' | 'maintainer' | 'noone';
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
  return {
    ...data,
    kind,
    fullPath,
    description: data.description ?? '',
    pending: !!(data.marked_for_deletion_at || data.marked_for_deletion_on),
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
  return normalize(kind, data);
}

export type Operation =
  | 'createProject'
  | 'createGroup'
  | 'openGroup'
  | 'edit'
  | 'archive'
  | 'unarchive'
  | 'delete'
  | 'restore'
  | 'transfer'
  | 'fork'
  | 'star'
  | 'unstar';
export type Fields = Record<string, string | boolean | number | string[]>;
export function operations(resource?: Resource): Operation[] {
  if (!resource) return ['createProject', 'createGroup', 'openGroup'];
  if (resource.pending) return ['restore'];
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
  return action === 'delete' || action === 'archive' || action === 'transfer';
}

export async function manageResource(
  connection: GitLabConnection,
  resource: Resource | undefined,
  action: Operation,
  fields: Fields,
  confirmation: string,
  signal: AbortSignal,
) {
  if (!operations(resource).includes(action))
    throw new LocalizedError('management.changed');
  if (action === 'openGroup') {
    if (!Number.isSafeInteger(fields.group_id) || Number(fields.group_id) < 1)
      throw new LocalizedError('management.invalidId');
    return getResource(connection, 'groups', Number(fields.group_id), signal);
  }
  if (action === 'createProject' || action === 'createGroup') {
    const kind = action === 'createProject' ? 'projects' : 'groups';
    return normalize(
      kind,
      await gitlabPost<ResponseData>(connection, `/${kind}`, fields, signal),
    );
  }
  if (!resource) throw new LocalizedError('management.changed');
  const { kind, id, fullPath } = resource;
  const path = `/${kind}/${id}`;
  if (needsConfirmation(action)) {
    if (confirmation !== fullPath)
      throw new LocalizedError('management.changed');
    const latest = await getResource(connection, kind, id, signal);
    if (
      latest.id !== id ||
      latest.fullPath !== fullPath ||
      !operations(latest).includes(action)
    )
      throw new LocalizedError('management.changed');
  }
  switch (action) {
    case 'delete':
      await gitlabDelete(connection, path, signal);
      return;
    case 'edit':
      return normalize(
        kind,
        await gitlabPut<ResponseData>(connection, path, fields, signal),
      );
    case 'transfer': {
      const target = kind === 'projects' ? fields.namespace : fields.group_id;
      if (!Number.isSafeInteger(target) || Number(target) < 1)
        throw new LocalizedError('management.changed');
      const move = kind === 'groups' ? gitlabPost : gitlabPut;
      await move(connection, `${path}/transfer`, fields, signal);
      return;
    }
    case 'fork':
      return normalize(
        kind,
        await gitlabPost<ResponseData>(
          connection,
          `${path}/fork`,
          fields,
          signal,
        ),
      );
    default:
      await gitlabPost(connection, `${path}/${action}`, {}, signal);
  }
}

export interface Destination {
  id: number;
  full_path: string;
}
export function findDestinations(
  connection: GitLabConnection,
  groupsOnly: boolean,
  search: string,
  signal: AbortSignal,
) {
  return fetchGitlabJson<Destination[]>(
    connection,
    groupsOnly ? '/groups' : '/namespaces',
    {
      signal,
      query: { search: search.split('/').filter(Boolean).at(-1), per_page: 20 },
    },
  );
}
