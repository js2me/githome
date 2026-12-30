import { GitLabApiError } from '@/shared/api/gitlab/client';
import type { GitLabMergeRequestChangeDC } from '@/shared/api/gitlab/data-contracts';
import {
  type Comparison,
  type ComparisonRefs,
  getRepositoryComparison,
} from '@/shared/api/gitlab/endpoints/repository/compare/get-comparison';
import { getChangePatchStats } from '@/shared/lib/diff/parse-unified-diff';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { displayGitPath } from '@/shared/lib/repository-files/path/display';

export function previewRefs(
  projectId: number,
  targetId: number,
  source: string,
  target: string,
): ComparisonRefs | undefined {
  // The endpoint belongs to the source project. GitLab compares the target's
  // merge base (from) with the proposed source head (to), including forks.
  const from = target.trim();
  const to = source.trim();
  if (!from || !to || (projectId === targetId && from === to)) return;
  return {
    from,
    to,
    straight: false,
    ...(projectId !== targetId && { from_project_id: targetId }),
  };
}

export function summarizeComparison(result: Comparison) {
  const hasCommits = Array.isArray(result?.commits);
  const hasFiles = Array.isArray(result?.diffs);
  if (!hasCommits && !hasFiles && !result?.compare_timeout)
    throw new Error('Invalid comparison');
  const commits = hasCommits
    ? result.commits.filter(
        (commit) => typeof commit?.id === 'string' && !!commit.id,
      )
    : [];
  const files = hasFiles
    ? result.diffs.filter(
        (file) =>
          typeof file?.new_path === 'string' &&
          typeof file.old_path === 'string',
      )
    : [];
  // A timeout can truncate files, but GitLab still guarantees the commit list.
  const incompleteFiles =
    !!result.compare_timeout ||
    !hasFiles ||
    files.length !== result.diffs.length;
  const incompleteCommits =
    !hasCommits || commits.length !== result.commits.length;
  let partial = incompleteFiles || incompleteCommits;
  let additions = 0;
  let deletions = 0;
  for (const file of files) {
    if (file.collapsed || file.too_large || typeof file.diff !== 'string')
      partial = true;
    if (typeof file.diff !== 'string' || !file.diff) continue;
    const stats = getChangePatchStats(file);
    additions += stats.additions;
    deletions += stats.deletions;
  }
  const count = (length: number, incomplete: boolean) =>
    incomplete ? (length ? `${length}+` : '—') : length;
  return {
    commits,
    files,
    partial,
    fileCount: count(files.length, incompleteFiles),
    commitCount: count(commits.length, incompleteCommits),
    additions,
    deletions,
  };
}

export type PreviewData = ReturnType<typeof summarizeComparison>;
export type PreviewResult = PreviewData | 'notFound' | 'error';

export function schedulePreview(
  connection: GitLabConnection,
  projectId: number,
  refs: ComparisonRefs,
  lifetime: AbortSignal,
  publish: (data: PreviewResult) => void,
) {
  const controller = new AbortController();
  const signal = AbortSignal.any([lifetime, controller.signal]);
  // A branch picker also accepts free text. Coalesce keystrokes and discard
  // late replies even when a desktop transport cannot cancel the HTTP request.
  const timer = setTimeout(async () => {
    if (signal.aborted) return;
    let data: PreviewResult;
    try {
      const result = await getRepositoryComparison(
        connection,
        projectId,
        refs,
        signal,
      );
      if (signal.aborted) return;
      data = summarizeComparison(result);
    } catch (error) {
      data =
        error instanceof GitLabApiError && error.status === 404
          ? 'notFound'
          : 'error';
    }
    if (!signal.aborted) publish(data);
  }, 220);
  return () => {
    clearTimeout(timer);
    controller.abort();
  };
}

export function previewPath(file: GitLabMergeRequestChangeDC) {
  if (file.renamed_file)
    return `${displayGitPath(file.old_path)} → ${displayGitPath(file.new_path)}`;
  return displayGitPath(file.deleted_file ? file.old_path : file.new_path);
}
