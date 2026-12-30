import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';
import { getRepositoryFileImage } from '../get-repository-file-blob';
import { getRepositoryFileContent } from '../get-repository-file-content';

export function revisionFiles(
  connection: GitLabConnection,
  projectId: number,
  signal: AbortSignal,
  baseRef?: string,
  headRef?: string,
) {
  const check = (ref: string) => {
    signal.throwIfAborted();
    if (!ref || (ref !== baseRef && ref !== headRef))
      throw new LocalizedError('files.couldNotLoadTheFileContents');
  };
  return {
    baseRef,
    headRef,
    async loadFileContent(path: string, ref: string, priority?: boolean) {
      check(ref);
      const text = await getRepositoryFileContent(
        connection,
        projectId,
        path,
        ref,
        signal,
        priority,
      );
      signal.throwIfAborted();
      return text;
    },
    async loadFileImage(path: string, ref: string, viewSignal: AbortSignal) {
      check(ref);
      const active = AbortSignal.any([signal, viewSignal]);
      active.throwIfAborted();
      if (!isOnline()) throw new LocalizedError('connection.offline');
      const blob = await getRepositoryFileImage(
        connection,
        projectId,
        path,
        ref,
        active,
      );
      active.throwIfAborted();
      return blob;
    },
  };
}
