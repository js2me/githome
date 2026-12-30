import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import { reconstructFilePatch } from '@/shared/lib/diff/synthesis/reconstruct-file-patch';
import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { isImageChange } from '@/shared/lib/gitlab/diff/is-image-change';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { gitlabFetch, normalizeGitlabBaseUrl } from '../../../../client';
import { enqueueGitLabFileContentRequest } from '../../../../file-content-request-queue';
import { checkText, readPatchResponse } from './limits';

function supportsTextPatch(change: ReviewFileChange) {
  return (
    !isImageChange(change) &&
    ![change.a_mode, change.b_mode].includes('160000') &&
    [change.old_path, change.new_path].every(
      (path) =>
        path &&
        !/[\r\n]/.test(path) &&
        !path.includes('\0') &&
        !path.split('/').some((part) => !part || part === '.' || part === '..'),
    )
  );
}

interface RevisionPair {
  base?: string;
  head?: string;
  read: (
    ref: string,
    read: (projectId: number) => Promise<string>,
  ) => Promise<string>;
  remotePatch?: (signal: AbortSignal) => Promise<string | undefined>;
}

export async function loadRevisionPatch(
  connection: GitLabConnection,
  target: RevisionPair,
  change: ReviewFileChange,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const { base, head } = target;
  if (
    (base === undefined ? !change.new_file : !isFullCommitSha(base)) ||
    !head ||
    !isFullCommitSha(head) ||
    (change.new_file && change.deleted_file) ||
    !supportsTextPatch(change)
  )
    throw new LocalizedError('reviewPatch.unsupported');
  const deadline = AbortSignal.timeout(25_000);
  const controller = new AbortController();
  const cancel = AbortSignal.any([signal, deadline, controller.signal]);
  try {
    // GitLab does not expose too_large patches.
    if (!change.too_large && target.remotePatch) {
      try {
        const patch = await target.remotePatch(cancel);
        cancel.throwIfAborted();
        if (patch) return { patch, local: false };
      } catch (error) {
        cancel.throwIfAborted();
        if (
          error instanceof LocalizedError &&
          'status' in error &&
          (error.status === 401 || error.status === 429)
        )
          throw error;
      }
    }

    const raw = (path: string, ref: string) =>
      enqueueGitLabFileContentRequest(
        `${connection.id}\0${normalizeGitlabBaseUrl(connection.gitlabUrl)}`,
        () =>
          target.read(ref, async (id) => {
            const response = await gitlabFetch(
              connection,
              `/projects/${id}/repository/files/${encodeURIComponent(path)}/raw?ref=${ref}`,
              cancel,
            );
            const commit = response.headers.get('X-Gitlab-Commit-Id');
            if (commit && commit !== ref) {
              void response.body?.cancel().catch(() => undefined);
              throw new LocalizedError('reviewPatch.changed');
            }
            return checkText(await readPatchResponse(response, cancel));
          }),
        cancel,
        true,
      );
    const patch = await reconstructFilePatch(change, base, head, raw, cancel);
    cancel.throwIfAborted();
    if (!patch) throw new LocalizedError('reviewPatch.unavailable');
    return { patch: checkText(patch, true), local: true };
  } catch (error) {
    signal.throwIfAborted();
    if (deadline.aborted) throw new LocalizedError('reviewPatch.timeout');
    if (error instanceof LocalizedError) throw error;
    throw new LocalizedError('reviewPatch.unavailable');
  } finally {
    controller.abort();
  }
}
