import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { GitLabGraphqlError, gitlabGraphql } from '../../../client';

interface FileRequest {
  iid: string;
  title: string;
  sourceBranch: string;
  targetBranch: string;
  author?: { username: string } | null;
}

export interface FileRequestPage {
  count: number;
  items: FileRequest[];
  next?: string;
  since: string;
}

interface Response {
  project?: {
    mergeRequests?: {
      count: number;
      nodes: FileRequest[];
      pageInfo: { hasNextPage: boolean; endCursor?: string | null };
    } | null;
  } | null;
}

export async function listFileRequests(
  connection: GitLabConnection,
  project: string,
  target: string,
  path: string,
  signal: AbortSignal,
  cursor?: { after: string; since: string },
): Promise<FileRequestPage> {
  // GitLab requires state, targetBranches and a 30-day time window with blobPath.
  // Keep that window fixed while paging to avoid skipping a result.
  const since =
    cursor?.since ?? new Date(Date.now() - 30 * 86400000).toISOString();
  const result = await gitlabGraphql<Response>(
    connection,
    `query FileMergeRequests($project: ID!, $target: String!, $path: String!, $since: Time!, $after: String) {
      project(fullPath: $project) {
        mergeRequests(state: opened, targetBranches: [$target], blobPath: $path, createdAfter: $since, first: 20, after: $after) {
          count
          nodes { iid title sourceBranch targetBranch author { username } }
          pageInfo { hasNextPage endCursor }
        }
      }
    }`,
    { project, target, path, since, after: cursor?.after },
    signal,
  ).catch((error) => {
    // Older installations lack the blob filter. Never substitute an unfiltered list.
    if (
      error instanceof GitLabGraphqlError &&
      error.errors.some(
        ({ extensions }) =>
          extensions?.code === 'argumentNotAccepted' ||
          extensions?.code === 'undefinedField',
      )
    )
      return null;
    throw error;
  });
  const list = result?.project?.mergeRequests;
  if (!list) return { count: 0, items: [], since };
  if (
    !Array.isArray(list.nodes) ||
    !Number.isSafeInteger(list.count) ||
    list.count < 0 ||
    list.nodes.some(
      (node) =>
        !node || !/^[1-9]\d*$/.test(node.iid) || node.targetBranch !== target,
    ) ||
    (list.pageInfo?.hasNextPage && !list.pageInfo.endCursor)
  )
    throw new LocalizedError('gitlab.gitlabReturnedAnInvalidList');
  return {
    count: list.count,
    items: list.nodes,
    since,
    next: list.pageInfo?.hasNextPage
      ? (list.pageInfo.endCursor ?? undefined)
      : undefined,
  };
}
