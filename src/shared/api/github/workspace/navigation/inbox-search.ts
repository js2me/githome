import type { CloudRequest } from '@/shared/api/forge/cloud-client';
import type { ForgeAccount, ForgePage } from '@/shared/api/forge/contracts';

export interface GithubInboxRequest {
  repository: string;
  number: number;
  title: string;
  draft?: boolean;
  comments?: number;
  author?: ForgeAccount;
  updatedAt?: string;
  sourceBranch?: string;
  targetBranch?: string;
  reviewDecision?: 'APPROVED' | 'CHANGES_REQUESTED' | 'REVIEW_REQUIRED' | null;
}

type SearchNode = Pick<
  GithubInboxRequest,
  'number' | 'title' | 'updatedAt' | 'reviewDecision'
> & {
  repository: { nameWithOwner: string };
  author: { login: string; name?: string | null; avatarUrl?: string } | null;
  isDraft: boolean;
  headRefName: string;
  baseRefName: string;
  comments: { totalCount: number };
};

interface SearchResponse {
  data?: {
    search: {
      nodes: (SearchNode | null)[];
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
    };
  };
  errors?: unknown[];
}

export async function searchGithubInbox(
  request: CloudRequest,
  search: string,
  cursor: string | undefined,
  signal: AbortSignal,
): Promise<ForgePage<GithubInboxRequest> | null> {
  const { data } = await request<SearchResponse>('/graphql', signal, {
    query: `
      query SearchInbox($search: String!, $cursor: String) {
        search(type: ISSUE, query: $search, first: 30, after: $cursor) {
          pageInfo { hasNextPage endCursor }
          nodes {
            ... on PullRequest {
              number title isDraft updatedAt headRefName baseRefName reviewDecision
              repository { nameWithOwner }
              author { login avatarUrl ... on User { name } }
              comments { totalCount }
            }
          }
        }
      }`,
    variables: {
      search: `${search} sort:updated-desc`,
      cursor: cursor ?? null,
    },
  });
  if (!data?.data || data.errors?.length) return null;
  const { nodes, pageInfo } = data.data.search;
  return {
    items: nodes.flatMap((pr) =>
      pr?.number
        ? [
            {
              repository: pr.repository.nameWithOwner,
              number: pr.number,
              title: pr.title,
              draft: pr.isDraft,
              updatedAt: pr.updatedAt,
              sourceBranch: pr.headRefName,
              targetBranch: pr.baseRefName,
              reviewDecision: pr.reviewDecision,
              comments: pr.comments.totalCount,
              author: pr.author
                ? {
                    name: pr.author.name || pr.author.login,
                    avatarUrl: pr.author.avatarUrl,
                    username: pr.author.login,
                  }
                : undefined,
            },
          ]
        : [],
    ),
    nextCursor:
      pageInfo.hasNextPage && pageInfo.endCursor
        ? `search:${pageInfo.endCursor}`
        : undefined,
  };
}
