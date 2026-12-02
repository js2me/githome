import type { CloudRequest } from '@/shared/api/forge/cloud-client';
import type { ForgePullRequestRef } from '@/shared/api/forge/contracts';
import { pullRequestPath, repositoryPath } from '../../paths';
import { type GithubChangedFile, mapGithubChange } from '../diff';
import { githubList, nextGithubPage } from '../list';

export interface GithubCommit {
  sha: string;
  commit: {
    message: string;
    author: { name: string; date: string } | null;
    committer?: { date: string } | null;
  };
  parents: { sha: string }[];
}

export const createGithubCommitsApi = (request: CloudRequest) => ({
  listPullCommits: (
    ref: ForgePullRequestRef,
    cursor: string | undefined,
    signal: AbortSignal,
  ) =>
    githubList<GithubCommit>(
      request,
      cursor ?? `${pullRequestPath(ref)}/commits?per_page=100`,
      signal,
    ),
  listBranchCommits: (
    repo: string,
    branch: string,
    cursor: string | undefined,
    signal: AbortSignal,
  ) =>
    githubList<GithubCommit>(
      request,
      cursor ??
        `${repositoryPath(repo)}/commits?sha=${encodeURIComponent(branch)}&per_page=30`,
      signal,
    ),
  listCommitFiles: async (
    repo: string,
    commit: string,
    cursor: string | undefined,
    signal: AbortSignal,
  ) => {
    const { data, headers } = await request<
      GithubCommit & { files?: GithubChangedFile[] }
    >(
      cursor ??
        `${repositoryPath(repo)}/commits/${encodeURIComponent(commit)}?per_page=100`,
      signal,
    );
    return {
      items: (data.files ?? []).map(mapGithubChange),
      parent: data.parents[0]?.sha,
      nextCursor: nextGithubPage(headers),
    };
  },
});
