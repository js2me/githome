import type { CloudRequest } from '@/shared/api/forge/cloud-client';
import type { ForgePullRequestRef } from '@/shared/api/forge/contracts';
import { mapAccount, type User } from '../../comment';
import { pullRequestPath, repositoryPath } from '../../paths';

export type GithubMergeMethod = 'merge' | 'squash' | 'rebase';

export const createGithubPullActionsApi = (request: CloudRequest) => ({
  getPullPermissions: async (repo: string, signal: AbortSignal) =>
    (
      await request<{
        permissions?: { push?: boolean };
        allow_merge_commit?: boolean;
        allow_squash_merge?: boolean;
        allow_rebase_merge?: boolean;
      }>(repositoryPath(repo), signal)
    ).data,
  getRequestedReviewers: async (
    ref: ForgePullRequestRef,
    signal: AbortSignal,
  ) => {
    const { data } = await request<{
      users: User[];
      teams: { slug: string }[];
    }>(`${pullRequestPath(ref)}/requested_reviewers`, signal);
    return {
      users: data.users.map(mapAccount),
      teams: data.teams.map(({ slug }) => slug),
    };
  },
  setRequestedReviewer: async (
    ref: ForgePullRequestRef,
    username: string,
    add: boolean,
    signal: AbortSignal,
  ) => {
    await request(
      `${pullRequestPath(ref)}/requested_reviewers`,
      signal,
      { reviewers: [username] },
      add ? 'POST' : 'DELETE',
    );
  },
  setPullState: async (
    ref: ForgePullRequestRef,
    state: 'open' | 'closed',
    signal: AbortSignal,
  ) => {
    await request(pullRequestPath(ref), signal, { state }, 'PATCH');
  },
  mergePullRequest: async (
    ref: ForgePullRequestRef,
    sha: string,
    method: GithubMergeMethod,
    signal: AbortSignal,
  ) =>
    (
      await request<{ merged: boolean; message?: string }>(
        `${pullRequestPath(ref)}/merge`,
        signal,
        { sha, merge_method: method },
        'PUT',
      )
    ).data,
});
