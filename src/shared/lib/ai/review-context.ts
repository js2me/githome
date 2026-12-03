import type { ForgeConnection } from '@/shared/api/forge/connection';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import type { AiReviewContext } from './types';

interface ReviewInput {
  connection: ForgeConnection | null;
  repository: string;
  projectId?: number;
  number: number;
  revision?: string | null;
  baseRevision?: string | null;
  title: string;
  description?: string | null;
  reviewUrl: string;
  sourceRepository?: string;
  sourceBranch?: string;
  canPush?: boolean;
}

const commitId = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i;

const repositoryPath = (path: string) => {
  const parts = path.split('/');
  if (
    parts.length < 2 ||
    parts.some(
      (part) =>
        !part ||
        part === '.' ||
        part === '..' ||
        /[?#\\\s]/.test(part) ||
        [...part].some((character) => character.charCodeAt(0) < 32),
    )
  )
    return null;
  return parts.map(encodeURIComponent).join('/');
};

function repositoryCloneUrl(connection: ForgeConnection, repository: string) {
  const { provider, gitlabUrl } = connection;
  const repo = repositoryPath(repository);
  if (!repo) return undefined;
  let url: URL;
  try {
    const root = gitlabUrl
      ? normalizeGitlabBaseUrl(gitlabUrl)
      : provider === 'github'
        ? 'https://github.com'
        : 'https://bitbucket.org';
    url = new URL(root);
  } catch {
    return undefined;
  }
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    return undefined;
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/${repo}.git`;
  return url.toString();
}

export const isAiCommitId = (ref: string) => commitId.test(ref);

export function createAiRepositoryWorkspace(
  connection: ForgeConnection,
  repository: string,
  revision: string,
) {
  const repositoryUrl = repositoryCloneUrl(connection, repository);
  if (!repositoryUrl || !isAiCommitId(revision)) return undefined;
  const { provider, gitlabUrl, gitToken } = connection;
  const username = gitlabUrl
    ? 'oauth2'
    : provider === 'github'
      ? 'x-access-token'
      : 'x-bitbucket-api-token-auth';
  return {
    repositoryUrl,
    revision,
    cacheScope: JSON.stringify([
      connection.id,
      connection.credentialsRevision ?? null,
    ]),
    ...(gitToken ? { credentials: { username, token: gitToken } } : {}),
  };
}

export function createAiReviewContext(
  input: ReviewInput,
): AiReviewContext | undefined {
  const { connection, number, revision } = input;
  if (!connection || !revision || !Number.isSafeInteger(number) || number < 1)
    return undefined;

  const { provider, gitlabUrl, gitToken } = connection;
  if (!repositoryPath(input.repository)) return undefined;
  // Bitbucket Cloud exposes the source repository and branch for fork PRs.
  const workspace = createAiRepositoryWorkspace(
    connection,
    provider === 'bitbucket'
      ? (input.sourceRepository ?? input.repository)
      : input.repository,
    revision,
  );
  if (!workspace) return undefined;
  const pushUrl = repositoryCloneUrl(
    connection,
    input.sourceRepository ?? input.repository,
  );

  const fetchRef = gitlabUrl
    ? `refs/merge-requests/${number}/head`
    : provider === 'github'
      ? `refs/pull/${number}/head`
      : input.sourceBranch
        ? `refs/heads/${input.sourceBranch}`
        : undefined;
  return {
    workspace: {
      ...workspace,
      ...(fetchRef ? { fetchRef } : {}),
      ...(input.canPush &&
        input.sourceBranch &&
        pushUrl && {
          push: {
            repositoryUrl: pushUrl,
            branch: input.sourceBranch,
          },
        }),
    },
    reviewUrl: input.reviewUrl,
    title: input.title,
    description: input.description ?? undefined,
    baseRevision: input.baseRevision ?? undefined,
    ...(gitToken.trim() && {
      forge: {
        connection: { ...connection },
        repository: input.repository,
        projectId: input.projectId,
        reviewNumber: number,
      },
    }),
  };
}
