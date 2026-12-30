import { GitLabGraphqlError, gitlabGraphql } from '@/shared/api/gitlab/client';
import {
  normalizeGitlabBaseUrl,
  parseWebUrl,
} from '@/shared/lib/gitlab/links/gitlab-url';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { RemoteRepository } from '../repository';

export interface LockTarget {
  project: string;
  path: string;
  directory: boolean;
  branch: string | null;
  defaultBranch: string;
}

export interface PathLock {
  id: string;
  path: string;
  createdAt: string;
  user: { id: string; name: string; username: string } | null;
}
export interface PathState {
  status: 'ready' | 'unavailable' | 'error';
  rows: PathLock[];
}

interface ProjectNode {
  id: string;
  userPermissions?: { readPathLocks: boolean };
  pathLocks?: {
    nodes: PathLock[];
    pageInfo: { hasNextPage: boolean; endCursor?: string | null };
  };
}

export function validGitPath(path: string) {
  return (
    typeof path === 'string' &&
    !path.includes('\0') &&
    path
      .split('/')
      .every(
        (part) =>
          !!part &&
          part !== '.' &&
          part !== '..' &&
          part.toLowerCase() !== '.git',
      )
  );
}
export const encodePath = (path: string) =>
  path.split('/').map(encodeURIComponent).join('/');

export function pathLockUrl(origin: string, target: LockTarget) {
  const url = parseWebUrl(normalizeGitlabBaseUrl(origin));
  if (
    !url ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !validGitPath(target.project) ||
    !validGitPath(target.path) ||
    !validGitPath(target.defaultBranch)
  )
    return;
  const type = target.directory ? 'tree' : 'blob';
  return `${url.href.replace(/\/+$/, '')}/${encodePath(target.project)}/-/${type}/${encodeURIComponent(target.defaultBranch)}/${encodePath(target.path)}?ref_type=heads`;
}

function related(target: string, actual: string) {
  return (
    actual === target ||
    target.startsWith(`${actual}/`) ||
    actual.startsWith(`${target}/`)
  );
}

async function listPathLocks(
  api: RemoteRepository,
  target: LockTarget,
): Promise<PathState> {
  const rows: PathLock[] = [];
  const seen = new Set<string>();
  const cursors = new Set<string>();
  const project = target.project;
  let after: string | undefined;
  do {
    const result = await gitlabGraphql<{ project: ProjectNode | null }>(
      api.connection,
      `query RepositoryPathLocks($project: ID!, $path: String!, $after: String) {
        project(fullPath: $project) {
          id
          pathLocks(path: $path, first: 50, after: $after) {
            nodes { id path createdAt user { id name username } }
            pageInfo { hasNextPage endCursor }
          }
        }
      }`,
      { project, path: target.path, after },
      api.signal,
    );
    const page = result.project?.pathLocks;
    if (
      result.project?.id !== `gid://gitlab/Project/${api.projectId}` ||
      !page ||
      !Array.isArray(page.nodes) ||
      typeof page.pageInfo?.hasNextPage !== 'boolean'
    )
      throw new LocalizedError('files.lockChanged');
    for (const row of page.nodes) {
      if (
        !row?.id ||
        !validGitPath(row.path) ||
        !related(target.path, row.path) ||
        seen.has(row.id) ||
        !Number.isFinite(Date.parse(row.createdAt))
      )
        throw new LocalizedError('files.lockChanged');
      seen.add(row.id);
      rows.push(row);
    }
    if (!page.pageInfo.hasNextPage) break;
    after = page.pageInfo.endCursor ?? undefined;
    if (!after || cursors.has(after))
      throw new LocalizedError('files.lockChanged');
    cursors.add(after);
  } while (after);
  return {
    status: 'ready',
    rows: rows.sort((a, b) => a.path.localeCompare(b.path)),
  };
}

// GitLab 19.7 exposes a GraphQL reader. Its web-only toggle takes a path,
// so a late competing lock could reverse the operation. Leave changes to GitLab.
export async function readPathLocks(
  api: RemoteRepository,
  target: LockTarget,
): Promise<PathState> {
  try {
    const { project } = await gitlabGraphql<{ project: ProjectNode | null }>(
      api.connection,
      `query RepositoryLockAccess($project: ID!) {
        project(fullPath: $project) {
          id
          userPermissions { readPathLocks }
        }
      }`,
      { project: target.project },
      api.signal,
    );
    if (project?.id !== `gid://gitlab/Project/${api.projectId}`)
      throw new LocalizedError('files.lockChanged');
    if (project.userPermissions?.readPathLocks === false)
      return { status: 'unavailable', rows: [] };
    if (project.userPermissions?.readPathLocks !== true)
      throw new LocalizedError('files.lockChanged');
    return await listPathLocks(api, target);
  } catch (error) {
    api.signal.throwIfAborted();
    const missing =
      error instanceof GitLabGraphqlError &&
      error.errors.length > 0 &&
      error.errors.every(
        (item) =>
          item.extensions?.code === 'undefinedField' &&
          item.message.includes('readPathLocks'),
      );
    return { status: missing ? 'unavailable' : 'error', rows: [] };
  }
}
