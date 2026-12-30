import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';
import { fetchGitlabJson, GitLabApiError, gitlabPost } from '../../../client';
import type { GitLabCommitDC, GitLabProjectDC } from '../../../data-contracts';
import { getProject } from '../../projects/get-project';
import { repositoryAccess } from '../commits/access';
import { validNewBranchName } from '../commits/create-branch';

type InitialFile = {
  action: 'create';
  file_path: string;
  content: string;
  encoding?: 'base64';
};

export function firstBranch(project?: GitLabProjectDC | null) {
  const name = project?.default_branch;
  return name && validNewBranchName(name) ? name : 'main';
}

export function readmeHeading(project?: GitLabProjectDC | null) {
  const heading =
    project?.name?.trim().replace(/\s+/gu, ' ') ||
    project?.path_with_namespace.split('/').at(-1) ||
    'README';
  return `# ${heading.replace(/[\\`*_[\]<>]/gu, '\\$&')}\n`;
}

export async function commitInitial(
  target: {
    connection: GitLabConnection;
    projectId: number;
    signal: AbortSignal;
  },
  branch: string,
  message: string,
  actions: InitialFile[],
) {
  const { connection, projectId, signal } = target;
  signal.throwIfAborted();
  if (!isOnline()) throw new LocalizedError('connection.offline');
  if (!validNewBranchName(branch))
    throw new LocalizedError('commits.badBranch');
  if (
    !Number.isSafeInteger(projectId) ||
    projectId <= 0 ||
    !message.trim() ||
    !actions.length ||
    actions.some((item) => item.action !== 'create' || !item.file_path)
  )
    throw new LocalizedError('commits.invalidTarget');
  // A cached project may still report an empty repository after someone
  // pushes the initial branch. Never turn this into a regular commit.
  const path = `/projects/${projectId}/repository`;
  const project = await getProject(connection, projectId, signal, 'no-store');
  if (project?.id !== projectId || !repositoryAccess(project, []).write)
    throw new LocalizedError('files.readOnly');
  if (
    project.empty_repo !== true &&
    (project.empty_repo !== undefined || project.default_branch)
  )
    throw new LocalizedError('initial.changed');
  const branches = await fetchGitlabJson<unknown>(
    connection,
    `${path}/branches`,
    {
      query: { per_page: 1 },
      signal,
      cache: 'no-store',
    },
  );
  if (!Array.isArray(branches) || branches.length)
    throw new LocalizedError('initial.changed');
  signal.throwIfAborted();
  if (!isOnline()) throw new LocalizedError('connection.offline');
  try {
    const result = await gitlabPost<GitLabCommitDC>(
      connection,
      `${path}/commits`,
      { branch, commit_message: message, actions },
      signal,
    );
    if (
      result?.id &&
      isFullCommitSha(result.id) &&
      result.parent_ids?.length === 0
    )
      return result;
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof GitLabApiError) {
      if (error.status === 403) throw new LocalizedError('files.readOnly');
      if (error.status === 409) throw new LocalizedError('initial.changed');
      if (error.status < 500) throw error;
    }
  }
  throw new LocalizedError('initial.uncertain');
}
