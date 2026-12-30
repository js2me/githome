import { fetchGitlabJson, GitLabApiError } from '@/shared/api/gitlab/client';
import {
  type ProjectRef,
  validId,
  validPath,
} from '@/shared/api/gitlab/endpoints/projects/forks/contracts';
import {
  type Comparison,
  getRepositoryComparison,
} from '@/shared/api/gitlab/endpoints/repository/compare/get-comparison';
import { revisionFiles } from '@/shared/api/gitlab/endpoints/repository/compare/revisions';
import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { gitlabCommitFilesHref } from '@/shared/lib/navigation/links/commit-files';
import type { GitDiffProps } from '@/shared/ui/git-diff/model/vm';

export interface ComparisonProjects {
  from: ProjectRef;
  to: ProjectRef;
}
export type FileComparison = Comparison & {
  revisions: { from: string; to: string };
  projects?: ComparisonProjects;
  patch?: {
    from: string;
    to: string;
    straight: boolean;
    signal: AbortSignal;
    fromProjectId?: number;
  };
} & Pick<
    GitDiffProps,
    | 'baseRef'
    | 'headRef'
    | 'loadFileContent'
    | 'loadFileImage'
    | 'loadRequestedPatch'
    | 'openFileHref'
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
  projects?: ComparisonProjects,
): Promise<FileComparison> {
  signal.throwIfAborted();
  const connection = { ...account };
  if (
    projects &&
    [projects.from, projects.to].some(
      (project) => !validId(project.id) || !validPath(project.fullPath),
    )
  )
    throw new LocalizedError('forks.noComparison');
  const baseId = projects?.from.id ?? projectId;
  const headId = projects?.to.id ?? projectId;
  const crossProject = baseId !== headId;
  const revision = async (
    id: number,
    path: string,
    fallback?: number,
  ): Promise<string | undefined> => {
    try {
      const commit = await fetchGitlabJson<{ id: string }>(
        connection,
        `/projects/${id}/repository/${path}`,
        { signal, cache: 'no-store' },
      );
      return sha(commit?.id);
    } catch (error) {
      if (
        fallback &&
        error instanceof GitLabApiError &&
        [403, 404].includes(error.status) &&
        !signal.aborted
      )
        return revision(fallback, path);
      // Some instances allow compare but restrict commits or merge_base.
      // Keep their patch without guessing the version behind a moving ref.
      signal.throwIfAborted();
      return undefined;
    }
  };
  const resolve = (id: number, ref: string) =>
    sha(ref) ??
    (ref && ref !== '.' && ref !== '..'
      ? revision(id, `commits/${encodeURIComponent(ref)}?stats=false`)
      : undefined);

  // Resolve before comparing. Every later request, including merge_base,
  // must address the same commits even if the branches move meanwhile.
  const [start, end] = await Promise.all([
    resolve(baseId, from),
    resolve(headId, to),
  ]);
  signal.throwIfAborted();
  const mergeBase = (target?: string) => {
    if (straight || start === target) return start;
    if (!start || !target) return;
    const params = new URLSearchParams([
      ['refs[]', start],
      ['refs[]', target],
    ]);
    return revision(
      headId,
      `merge_base?${params}`,
      crossProject ? baseId : undefined,
    );
  };
  const [result, base] = await Promise.all([
    getRepositoryComparison(
      connection,
      headId,
      {
        from: start ?? from,
        to: end ?? to,
        straight,
        ...(crossProject && { from_project_id: baseId }),
      },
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
    revisions: { from, to },
    projects,
    ...revisionFiles(connection, headId, signal, baseRef, headRef, baseId),
    openFileHref: (change) =>
      gitlabCommitFilesHref(
        change.deleted_file ? baseId : headId,
        connection.id,
        change.deleted_file ? baseRef : headRef,
        change.deleted_file ? change.old_path : change.new_path,
      ) ?? null,
    patch:
      start && headRef && start !== headRef
        ? {
            from: start,
            to: headRef,
            straight,
            signal,
            ...(projects && { fromProjectId: baseId }),
          }
        : undefined,
  };
}
