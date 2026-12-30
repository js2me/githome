import { fetchGitlabJson } from '@/shared/api/gitlab/client';
import {
  type Comparison,
  getRepositoryComparison,
} from '@/shared/api/gitlab/endpoints/repository/compare/get-comparison';
import { revisionFiles } from '@/shared/api/gitlab/endpoints/repository/compare/revisions';
import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { GitDiffProps } from '@/shared/ui/git-diff/model/vm';

export type FileComparison = Comparison & {
  patch?: { from: string; to: string; straight: boolean; signal: AbortSignal };
} & Pick<
    GitDiffProps,
    'baseRef' | 'headRef' | 'loadFileContent' | 'loadFileImage'
  >;

const sha = (id: unknown) =>
  typeof id === 'string' && isFullCommitSha(id) ? id.toLowerCase() : undefined;

export async function compareFiles(
  account: GitLabConnection,
  projectId: number,
  from: string,
  to: string,
  straight: boolean,
  signal: AbortSignal,
): Promise<FileComparison> {
  signal.throwIfAborted();
  const connection = { ...account };
  const repository = `/projects/${projectId}/repository`;
  const revision = async (path: string) => {
    try {
      const commit = await fetchGitlabJson<{ id: string }>(
        connection,
        `${repository}/${path}`,
        { signal, cache: 'no-store' },
      );
      return sha(commit?.id);
    } catch {
      // Some instances allow compare but restrict commits or merge_base.
      // Keep their patch without guessing the version behind a moving ref.
      signal.throwIfAborted();
      return undefined;
    }
  };
  const resolve = (ref: string) =>
    sha(ref) ??
    (ref && ref !== '.' && ref !== '..'
      ? revision(`commits/${encodeURIComponent(ref)}?stats=false`)
      : undefined);

  // Resolve before comparing. Every later request, including merge_base,
  // must address the same commits even if the branches move meanwhile.
  const [start, end] = await Promise.all([resolve(from), resolve(to)]);
  signal.throwIfAborted();
  const mergeBase = (target?: string) => {
    if (straight || start === target) return start;
    if (!start || !target) return;
    const params = new URLSearchParams([
      ['refs[]', start],
      ['refs[]', target],
    ]);
    return revision(`merge_base?${params}`);
  };
  const [result, base] = await Promise.all([
    getRepositoryComparison(
      connection,
      projectId,
      { from: start ?? from, to: end ?? to, straight },
      signal,
    ),
    mergeBase(end),
  ]);
  signal.throwIfAborted();
  const reported = sha(result.commit?.id);
  const mismatch = reported && end && reported !== end;
  const headRef = mismatch ? undefined : (end ?? reported);
  // A compare response may supply the exact head even when resolving the
  // target by name failed. Reuse that SHA, never re-read the moving branch.
  const baseRef = mismatch
    ? undefined
    : !end && reported
      ? await mergeBase(reported)
      : base;
  signal.throwIfAborted();
  return {
    ...result,
    ...revisionFiles(connection, projectId, signal, baseRef, headRef),
    patch:
      start && headRef && start !== headRef
        ? { from: start, to: headRef, straight, signal }
        : undefined,
  };
}
