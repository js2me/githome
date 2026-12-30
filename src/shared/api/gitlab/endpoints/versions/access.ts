import { fetchGitlabJson, GitLabApiError } from '../../client';
import type { GitLabProjectDC } from '../../data-contracts';
import { fetchPaginatedItemsByKey } from '../../fetch-paginated-items';
import { projectAccess } from '../members/access-requests';
import type { Access } from '../protection/rules';
import { type Scope, type Snapshot, validId } from './contracts';

interface ProtectedTag {
  name: string;
  create_access_levels: Access[];
}
type Project = GitLabProjectDC & { releases_access_level?: string };

export function writable(project: Project) {
  return (
    !project.archived &&
    !project.marked_for_deletion_at &&
    !project.marked_for_deletion_on &&
    project.repository_access_level !== 'disabled'
  );
}

export function canCreateVersion(project: Project | null, release: boolean) {
  if (
    !project ||
    !writable(project) ||
    (release && project.releases_access_level === 'disabled')
  )
    return false;
  const level = projectAccess(project);
  // Lightweight project listings can omit permissions. GitLab authorizes
  // normal tag creation, while mutations on existing versions require detail.
  return !project.permissions || level >= 30;
}

export function matchesTag(pattern: string, name: string) {
  if (!pattern.includes('*')) return pattern === name;
  const parts = pattern.split('*');
  const first = parts.shift() ?? '';
  const last = parts.pop() ?? '';
  if (!name.startsWith(first) || !name.endsWith(last)) return false;
  let offset = first.length;
  for (const part of parts) {
    if (!part) continue;
    const pos = name.indexOf(part, offset);
    if (pos < 0) return false;
    offset = pos + part.length;
  }
  return offset + last.length <= name.length;
}

function roleAllowed(entry: Access, level: number) {
  if (
    entry.user_id != null ||
    entry.group_id != null ||
    entry.deploy_key_id != null ||
    entry.member_role_id != null
  )
    return false;
  // Hidden groups and deploy keys have null IDs. Their fallback level
  // must not grant all maintainers permission to write.
  const { access_level: required, access_level_description: description } =
    entry;
  if (required === 30)
    return (
      level >= 30 &&
      (!description ||
        description === 'Developers + Maintainers' ||
        description === 'Developers')
    );
  return (
    required === 40 &&
    level >= 40 &&
    (!description || description === 'Maintainers')
  );
}

async function protectedAccess(
  scope: Scope,
  level: number,
  actor: number,
  signal: AbortSignal,
) {
  const rules = await fetchPaginatedItemsByKey(
    (rule: ProtectedTag) => rule.name,
    scope.connection,
    `/projects/${scope.projectId}/protected_tags`,
    {},
    signal,
    undefined,
    'no-store',
  );
  const memberships = new Set<number>();
  for (const rule of rules) {
    if (
      typeof rule.name !== 'string' ||
      !matchesTag(rule.name, scope.name) ||
      !Array.isArray(rule.create_access_levels)
    )
      continue;
    for (const entry of rule.create_access_levels) {
      if (entry.user_id === actor) return true;
      if (validId(entry.group_id)) memberships.add(entry.group_id);
      if (roleAllowed(entry, level)) return true;
    }
  }
  for (const groupId of memberships) {
    try {
      const member = await fetchGitlabJson<{
        id: number;
        access_level: number;
      }>(scope.connection, `/groups/${groupId}/members/${actor}`, {
        signal,
        cache: 'no-store',
      });
      if (member?.id === actor && validId(member.access_level)) return true;
    } catch (error) {
      if (
        !(error instanceof GitLabApiError && [403, 404].includes(error.status))
      )
        throw error;
    }
  }
  return false;
}

export async function mayPublish(
  scope: Scope,
  project: Project,
  actor: number,
  isProtected: boolean,
  signal: AbortSignal,
) {
  const level = projectAccess(project);
  if (
    ![30, 40, 50].includes(level) ||
    !writable(project) ||
    project.releases_access_level === 'disabled'
  )
    return false;
  if (!isProtected) return true;
  try {
    return await protectedAccess(scope, level, actor, signal);
  } catch (error) {
    if (
      error instanceof GitLabApiError &&
      [401, 403, 404].includes(error.status)
    )
      return false;
    throw error;
  }
}
export const canRemoveTag = (state: Snapshot) =>
  state.allowed &&
  state.release === null &&
  state.tag.release === null &&
  (!state.tag.protected || state.level >= 40);
