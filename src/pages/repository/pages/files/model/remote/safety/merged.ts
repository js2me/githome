import { projectAccess } from '@/shared/api/gitlab/endpoints/members/access-requests';
import { getProject } from '@/shared/api/gitlab/endpoints/projects/get-project';
import { fetchPaginatedItemsByKey } from '@/shared/api/gitlab/fetch-paginated-items';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { RepositoryBranch } from '@/shared/lib/repository-files/contracts';
import { canDelete, type RemoteRepository } from '../repository';

export interface MergedReview {
  projectPath: string;
  base: string;
  baseSha: string;
  branches: RepositoryBranch[];
}

export async function reviewMerged(
  api: RemoteRepository,
  projectPath: string,
  base: string | null,
): Promise<MergedReview> {
  const { connection, projectId, signal } = api;
  const [project, rows] = await Promise.all([
    getProject(connection, projectId, signal, 'no-store'),
    fetchPaginatedItemsByKey(
      (branch: RepositoryBranch) => branch.name,
      connection,
      `${api.path}/branches`,
      {},
      signal,
      undefined,
      'no-store',
    ),
  ]);
  const current = rows.find((item) => item.default);
  if (
    !base ||
    project.id !== projectId ||
    project.path_with_namespace !== projectPath ||
    project.default_branch !== base ||
    current?.name !== base ||
    !current.commit?.id ||
    rows.filter((item) => item.default).length !== 1
  )
    throw new LocalizedError('files.cleanupChanged');
  if (
    project.archived ||
    project.marked_for_deletion_at ||
    project.marked_for_deletion_on ||
    project.repository_access_level === 'disabled' ||
    projectAccess(project) < 30
  )
    throw new LocalizedError('files.readOnly');
  const branches = rows
    .filter((item) => item.merged && canDelete(item, base))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  if (
    branches.some(
      (item) =>
        !item.commit?.id || item.protected !== false || item.default !== false,
    )
  )
    throw new LocalizedError('files.cleanupChanged');
  return { projectPath, base, baseSha: current.commit.id, branches };
}

function sameBranches(original: MergedReview, current: MergedReview) {
  return (
    original.baseSha === current.baseSha &&
    original.branches.length === current.branches.length &&
    original.branches.every(
      (item, i) =>
        current.branches[i].name === item.name &&
        current.branches[i].commit?.id === item.commit?.id,
    )
  );
}

export async function removeMerged(
  api: RemoteRepository,
  original: MergedReview,
  active: string | null,
  queued: (name: string) => boolean,
  progress: (count: number) => void,
) {
  const current = await reviewMerged(api, original.projectPath, original.base);
  if (!current.branches.length || !sameBranches(original, current))
    throw new LocalizedError('files.cleanupChanged');
  if (current.branches.some((branch) => queued(branch.name)))
    throw new LocalizedError('files.queuedWarning');
  // /merged_branches runs asynchronously and could include branches that
  // merged after confirmation. Delete only reviewed heads, active branch last.
  const targets = current.branches.toSorted(
    (a, b) => Number(a.name === active) - Number(b.name === active),
  );
  let count = 0;
  for (const branch of targets) {
    try {
      api.signal.throwIfAborted();
      if (queued(branch.name)) throw new LocalizedError('files.queuedWarning');
      await api.deleteBranch(branch, original.base, true);
      progress(++count);
    } catch (error) {
      api.signal.throwIfAborted();
      if (!count) throw error;
      throw new LocalizedError(
        'files.cleanupStopped',
        { deleted: count, total: targets.length, name: branch.name },
        error instanceof Error ? error.message : undefined,
      );
    }
  }
  return targets.some((item) => item.name === active) ? original.base : active;
}
