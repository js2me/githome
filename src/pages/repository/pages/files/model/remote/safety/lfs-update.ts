import {
  GitLabApiError,
  gitlabFetch,
  gitlabPut,
} from '@/shared/api/gitlab/client';
import { getProject } from '@/shared/api/gitlab/endpoints/projects/get-project';
import { checkBranch } from '@/shared/api/gitlab/endpoints/protection/rules';
import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { encodeBytes } from '../edit';
import type { RemoteRepository, Snapshot } from '../repository';
import { lfsTracked, snapshotPointer } from './lfs';

export async function readAttributes(
  api: RemoteRepository,
  file: string,
  commit: string,
) {
  const parts = file.split('/');
  const lines = [];
  for (let depth = 0; depth < parts.length; depth++) {
    const path = [...parts.slice(0, depth), '.gitattributes'].join('/');
    try {
      const response = await gitlabFetch(
        api.connection,
        `${api.filePath(path)}/raw?ref=${commit}`,
        api.signal,
        { cache: 'no-store', redirect: 'error' },
      );
      if (/text\/html/i.test(response.headers.get('content-type') ?? ''))
        throw new LocalizedError('files.lfsLocal');
      const text = new TextDecoder('utf-8', {
        fatal: true,
        ignoreBOM: true,
      }).decode(await response.arrayBuffer());
      if (text.includes('\uFEFF') || text.includes('\0'))
        throw new LocalizedError('files.lfsLocal');
      lines.push(text);
    } catch (error) {
      if (!(error instanceof GitLabApiError) || error.status !== 404)
        throw error;
      lines.push('');
    }
  }
  return lines;
}

export async function verifyLfs(
  api: RemoteRepository,
  path: string,
  snapshot: Snapshot,
) {
  const pointer = snapshotPointer(snapshot);
  if (
    !snapshot.commit_id ||
    !isFullCommitSha(snapshot.commit_id) ||
    !snapshot.last_commit_id ||
    !pointer ||
    pointer.extensions ||
    !crypto.subtle
  )
    throw new LocalizedError('files.lfsLocal');
  try {
    const [project, files] = await Promise.all([
      getProject(api.connection, api.projectId, api.signal, 'no-store'),
      readAttributes(api, path, snapshot.commit_id),
    ]);
    if (
      project.id === api.projectId &&
      project.lfs_enabled === true &&
      !project.archived &&
      !project.marked_for_deletion_at &&
      !project.marked_for_deletion_on &&
      lfsTracked(path, files)
    )
      return;
  } catch {
    api.signal.throwIfAborted();
  }
  throw new LocalizedError('files.lfsLocal');
}

async function checkNewBranch(api: RemoteRepository, branch: string) {
  if (branch === '.' || branch === '..')
    throw new LocalizedError('files.invalidPath');
  try {
    await checkBranch(api, branch, api.signal);
  } catch (error) {
    if (error instanceof GitLabApiError && error.status === 404) return;
    throw error;
  }
  throw new LocalizedError('files.branchExists');
}

export async function contentOid(bytes: ArrayBuffer) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}

// GitLab 19.7 applies the LFS transformer to updates in Files::UpdateService,
// while the multi-action commits endpoint only transforms creates.
export async function replaceLfs(
  api: RemoteRepository,
  path: string,
  base: string,
  snapshot: Snapshot,
  data: FormData,
) {
  const branch = String(data.get('branch') ?? '').trim();
  const message = String(data.get('message') ?? '').trim();
  const file = data.get('upload');
  if (
    !branch ||
    !message ||
    !(file instanceof File) ||
    !file.name ||
    data.getAll('upload').length !== 1
  )
    throw new LocalizedError('files.required');
  await verifyLfs(api, path, snapshot);
  const bytes = await file.arrayBuffer();
  const oid = await contentOid(bytes);
  if (snapshotPointer(snapshot)?.oid === oid)
    throw new LocalizedError('files.noChanges');
  const content = encodeBytes(new Uint8Array(bytes));
  if (branch !== base) await checkNewBranch(api, branch);
  const [current, head] = await Promise.all([
    api.snapshot(path, base),
    checkBranch(api, base, api.signal),
  ]);
  if (
    head.name !== base ||
    head.commit?.id !== snapshot.commit_id ||
    current.commit_id !== snapshot.commit_id ||
    current.last_commit_id !== snapshot.last_commit_id ||
    current.content !== snapshot.content
  )
    throw new LocalizedError('files.lfsChanged');
  if (branch === base && head.can_push === false)
    throw new LocalizedError('files.readOnly');
  api.signal.throwIfAborted();
  const result = await gitlabPut<{ file_path: string; branch: string }>(
    api.connection,
    api.filePath(path),
    {
      branch,
      start_branch: branch !== base ? base : undefined,
      commit_message: message,
      last_commit_id: snapshot.last_commit_id,
      encoding: 'base64',
      content,
    },
    api.signal,
  ).catch((error: unknown) => {
    api.signal.throwIfAborted();
    if (error instanceof GitLabApiError) {
      if ([403, 404, 405, 413].includes(error.status))
        throw new LocalizedError(
          'files.lfsLocal',
          undefined,
          String(error.status),
        );
      throw error;
    }
    // A disconnected client cannot assume an upload failed.
    return undefined;
  });
  if (result?.branch !== branch || result.file_path !== path) return;
  try {
    const saved = await api.snapshot(path, branch);
    const actual = snapshotPointer(saved);
    if (
      actual?.oid === oid &&
      actual.size === file.size &&
      saved.last_commit_id &&
      saved.last_commit_id !== snapshot.last_commit_id
    )
      return { nextPath: path, nextBranch: branch };
  } catch {
    api.signal.throwIfAborted();
  }
}
