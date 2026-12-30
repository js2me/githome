import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';
import { getRepositoryFileImage } from '../get-repository-file-blob';
import { getRepositoryFileContent } from '../get-repository-file-content';
import { loadRevisionPatch } from './patch/load';

export function revisionFiles(
  connection: GitLabConnection,
  projectId: number,
  signal: AbortSignal,
  baseRef?: string,
  headRef?: string,
  baseProjectId = projectId,
) {
  const check = (ref: string) => {
    signal.throwIfAborted();
    if (!ref || (ref !== baseRef && ref !== headRef))
      throw new LocalizedError('files.couldNotLoadTheFileContents');
    return ref === baseRef ? baseProjectId : projectId;
  };
  return {
    baseRef,
    headRef,
    async loadRequestedPatch(
      change: ReviewFileChange,
      viewSignal: AbortSignal,
    ) {
      const active = AbortSignal.any([signal, viewSignal]);
      active.throwIfAborted();
      if (!isOnline()) throw new LocalizedError('connection.offline');
      return loadRevisionPatch(
        connection,
        {
          base: baseRef,
          head: headRef,
          read: (ref, read) => read(check(ref)),
        },
        change,
        active,
      );
    },
    async loadFileContent(path: string, ref: string, priority?: boolean) {
      const source = check(ref);
      const text = await getRepositoryFileContent(
        connection,
        source,
        path,
        ref,
        signal,
        priority,
      );
      signal.throwIfAborted();
      return text;
    },
    async loadFileImage(path: string, ref: string, viewSignal: AbortSignal) {
      const source = check(ref);
      const active = AbortSignal.any([signal, viewSignal]);
      active.throwIfAborted();
      if (!isOnline()) throw new LocalizedError('connection.offline');
      const blob = await getRepositoryFileImage(
        connection,
        source,
        path,
        ref,
        active,
      );
      active.throwIfAborted();
      return blob;
    },
  };
}
