import {
  buildGitlabPath,
  GitLabApiError,
  gitlabFetch,
} from '@/shared/api/gitlab/client';
import type { GitLabProjectDC } from '@/shared/api/gitlab/data-contracts';
import { getCurrentUser } from '@/shared/api/gitlab/endpoints/get-current-user';
import { projectAccess } from '@/shared/api/gitlab/endpoints/members/access-requests';
import { getProject } from '@/shared/api/gitlab/endpoints/projects/get-project';
import { checkBranch } from '@/shared/api/gitlab/endpoints/protection/rules';
import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { validGitPath } from '../folders/path';
import type { RemoteRepository } from '../repository';
import { lockablePath } from '../safety/lfs';
import { readAttributes } from '../safety/lfs-update';
import { type ExclusiveLock, ExclusiveLocks, sameExclusive } from './exclusive';
import {
  type LockTarget,
  type PathState,
  pathLockUrl,
  readPathLocks,
} from './path-locks';

interface ExclusiveState {
  status: 'ready' | 'disabled' | 'error';
  actor?: number;
  username?: string;
  head?: string;
  lock?: ExclusiveLock | null;
  lockable?: boolean;
  ours?: boolean;
}
export interface LockReview {
  target: LockTarget;
  paths: PathState;
  exclusive: ExclusiveState;
  action?: 'create' | 'remove';
  url: string;
}

async function fileHead(api: RemoteRepository, path: string, branch: string) {
  if (!validGitPath(branch)) throw new LocalizedError('files.lockChanged');
  const response = await gitlabFetch(
    api.connection,
    buildGitlabPath(api.filePath(path), { ref: branch }),
    api.signal,
    { method: 'HEAD', cache: 'no-store', redirect: 'error' },
  );
  if (/text\/html/i.test(response.headers.get('content-type') ?? ''))
    throw new LocalizedError('files.lockChanged');
  const header = response.headers.get('X-Gitlab-Commit-Id');
  if (header && isFullCommitSha(header)) return header;
  const current = await checkBranch(api, branch, api.signal);
  if (
    current.name !== branch ||
    !current.commit?.id ||
    !isFullCommitSha(current.commit.id)
  )
    throw new LocalizedError('files.lockChanged');
  return current.commit.id;
}

async function inspectExclusive(
  api: RemoteRepository,
  target: LockTarget,
  project: GitLabProjectDC,
): Promise<ExclusiveState> {
  if (target.directory || project.lfs_enabled === false)
    return { status: 'disabled' };
  if (project.lfs_enabled !== true) return { status: 'error' };
  try {
    const actor = await getCurrentUser(api.connection, api.signal);
    if (!Number.isSafeInteger(actor.id) || actor.id <= 0 || !actor.username)
      return { status: 'error' };
    const service = new ExclusiveLocks(api, target, actor.username);
    const lock = await service.read();
    const state: ExclusiveState = {
      status: 'ready',
      actor: actor.id,
      username: actor.username,
      lock,
    };
    if (
      !target.branch ||
      project.archived ||
      project.marked_for_deletion_at ||
      project.marked_for_deletion_on ||
      project.repository_access_level === 'disabled' ||
      projectAccess(project) < 30
    )
      return state;
    try {
      if (lock) {
        state.ours = await service.ours(lock);
        if (!state.ours) return state;
      }
      const head = await fileHead(api, target.path, target.branch);
      if (!lock)
        state.lockable = lockablePath(
          target.path,
          await readAttributes(api, target.path, head),
        );
      state.head = head;
    } catch {
      api.signal.throwIfAborted();
    }
    return state;
  } catch {
    api.signal.throwIfAborted();
    return { status: 'error' };
  }
}

function availableAction(paths: PathState, exclusive: ExclusiveState) {
  if (!exclusive.head || paths.status === 'error') return;
  // GitLab can synchronize an LFS lock with a default branch path lock.
  // Never unlock a different user's matching or enclosing lock as a side effect.
  if (
    paths.rows.some(
      (row) => row.user?.id !== `gid://gitlab/User/${exclusive.actor}`,
    )
  )
    return;
  if (exclusive.lock && exclusive.ours === true) return 'remove';
  if (exclusive.lock === null && exclusive.lockable === true) return 'create';
}

export async function reviewLocks(
  api: RemoteRepository,
  target: LockTarget,
): Promise<LockReview> {
  const url = pathLockUrl(api.connection.gitlabUrl, target);
  if (!url) throw new LocalizedError('files.lockChanged');
  const project = await getProject(
    api.connection,
    target.project,
    api.signal,
    'no-store',
  );
  if (
    project.id !== api.projectId ||
    project.path_with_namespace !== target.project ||
    project.default_branch !== target.defaultBranch
  )
    throw new LocalizedError('files.lockChanged');
  const [paths, exclusive] = await Promise.all([
    readPathLocks(api, target),
    inspectExclusive(api, target, project),
  ]);
  api.signal.throwIfAborted();
  return {
    target,
    url,
    paths,
    exclusive,
    action: availableAction(paths, exclusive),
  };
}

function sameReview(before: LockReview, after: LockReview) {
  const first = before.exclusive;
  const next = after.exclusive;
  if (
    before.url !== after.url ||
    before.action !== after.action ||
    first.actor !== next.actor ||
    first.username !== next.username ||
    first.head !== next.head ||
    before.paths.status !== after.paths.status ||
    before.paths.rows.length !== after.paths.rows.length
  )
    return false;
  if (
    !before.paths.rows.every((row, i) => {
      const current = after.paths.rows[i];
      return (
        row.id === current.id &&
        row.path === current.path &&
        row.createdAt === current.createdAt &&
        row.user?.id === current.user?.id
      );
    })
  )
    return false;
  return first.lock && next.lock
    ? sameExclusive(first.lock, next.lock)
    : first.lock === next.lock;
}

export async function changeLock(api: RemoteRepository, approved: LockReview) {
  if (!approved.action) throw new LocalizedError('files.lockChanged');
  const review = await reviewLocks(api, approved.target);
  const { username, lock } = review.exclusive;
  if (!sameReview(approved, review) || !username || lock === undefined)
    throw new LocalizedError('files.lockChanged');
  const service = new ExclusiveLocks(api, approved.target, username);
  api.signal.throwIfAborted();
  let applied: ExclusiveLock;
  try {
    applied = await service.change(lock);
  } catch (error) {
    api.signal.throwIfAborted();
    if (error instanceof GitLabApiError && error.status < 500) {
      if ([404, 409].includes(error.status))
        throw new LocalizedError('files.lockChanged');
      throw error;
    }
    throw new LocalizedError('files.lockUnverified');
  }
  const updated = await reviewLocks(api, approved.target).catch(() => {
    api.signal.throwIfAborted();
    return undefined;
  });
  const current = updated?.exclusive;
  if (
    !updated ||
    current?.actor !== review.exclusive.actor ||
    current?.status !== 'ready' ||
    (lock
      ? current.lock !== null
      : !current.lock ||
        current.ours !== true ||
        !sameExclusive(current.lock, applied))
  )
    throw new LocalizedError('files.lockUnverified');
  return updated;
}
