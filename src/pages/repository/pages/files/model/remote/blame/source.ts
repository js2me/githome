import { getRepositoryFileContent } from '@/shared/api/gitlab/endpoints/repository/get-repository-file-content';
import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { gitlabCommitFilesHref } from '@/shared/lib/navigation/links/commit-files';
import { resolveFileCommit } from '../../files/permalink';
import type { FilesPageVM } from '../../vm';
import { validGitPath } from '../folders/path';
import type { RemoteRepository } from '../repository';
import { lfsPointer } from '../safety/lfs';

export interface BlameTarget {
  sha: string;
  path: string;
}
export interface LineRange {
  start: number;
  end: number;
}
export interface BlameSource extends BlameTarget {
  lines: string[];
  selection?: LineRange;
}
export function blameSource(
  target: BlameTarget,
  content: string,
  selection?: LineRange,
): BlameSource {
  if (
    !validGitPath(target.path) ||
    !isFullCommitSha(target.sha) ||
    content.includes('\0') ||
    lfsPointer(content)
  )
    throw new LocalizedError('blame.unavailable');
  // Git counts a final newline as the end of a line, not an extra empty line.
  const lines = content.split(/\r?\n/);
  if (!lines.at(-1)) lines.pop();
  const start = selection?.start;
  const end = Math.min(selection?.end ?? 0, lines.length);
  return {
    ...target,
    lines,
    selection:
      start && start >= 1 && end >= start && (start > 1 || end < lines.length)
        ? { start, end }
        : undefined,
  };
}
export async function displayedSource(
  api: RemoteRepository,
  files: FilesPageVM,
) {
  const {
    ref,
    selectedFilePath: path,
    fileContent: content,
    activeLines: selection,
  } = files;
  if (
    !ref ||
    !path ||
    content === null ||
    files.isFileContentLoading ||
    files.fileContentStatus
  )
    throw new LocalizedError('blame.unavailable');
  const id =
    files.commitsModel.selectedCommitSha ??
    files.fileContentQuery.data?.commitId;
  if (id && isFullCommitSha(id))
    return blameSource({ sha: id, path }, content, selection);
  try {
    const sha = await resolveFileCommit(api, path, ref, content, null);
    return blameSource({ sha, path }, content, selection);
  } catch (error) {
    if (error instanceof LocalizedError && error.key === 'files.copyFailed')
      throw new LocalizedError('blame.changed');
    throw error;
  }
}
export async function previousSource(
  api: RemoteRepository,
  target: BlameTarget,
) {
  if (!validGitPath(target.path) || !isFullCommitSha(target.sha))
    throw new LocalizedError('blame.unavailable');
  const content = await getRepositoryFileContent(
    api.connection,
    api.projectId,
    target.path,
    target.sha,
    api.signal,
  );
  return blameSource(target, content);
}
export function blameHref(
  files: FilesPageVM,
  target: BlameTarget,
  line?: number,
) {
  const url = gitlabCommitFilesHref(
    files.projectId,
    files.connection?.id,
    target.sha,
    target.path,
  );
  return url && line ? `${url}&lines=L${line}` : url;
}
