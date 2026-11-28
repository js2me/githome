import type { CloudRequest } from '@/shared/api/forge/cloud-client';
import type { ForgePullRequestRef } from '@/shared/api/forge/contracts';
import { repositoryPath } from '../../paths';
import { githubList } from '../list';

export interface GithubLabel {
  id: number;
  name: string;
  color: string;
}
export interface GithubReaction {
  id: number;
  content: string;
  user: { id: number } | null;
}
export type GithubVote = '+1' | '-1';

const issuePath = (ref: ForgePullRequestRef) =>
  `${repositoryPath(ref.repositoryId)}/issues/${ref.number}`;

export const createGithubMetadataApi = (request: CloudRequest) => ({
  listLabels: (repo: string, cursor: string | undefined, signal: AbortSignal) =>
    githubList<GithubLabel>(
      request,
      cursor ?? `${repositoryPath(repo)}/labels?per_page=100`,
      signal,
    ),
  addPullLabel: async (
    ref: ForgePullRequestRef,
    label: string,
    signal: AbortSignal,
  ) =>
    (
      await request<GithubLabel[]>(`${issuePath(ref)}/labels`, signal, {
        labels: [label],
      })
    ).data,
  removePullLabel: async (
    ref: ForgePullRequestRef,
    label: string,
    signal: AbortSignal,
  ) =>
    (
      await request<GithubLabel[]>(
        `${issuePath(ref)}/labels/${encodeURIComponent(label)}`,
        signal,
        undefined,
        'DELETE',
      )
    ).data,
  listPullReactions: (
    ref: ForgePullRequestRef,
    cursor: string | undefined,
    signal: AbortSignal,
  ) =>
    githubList<GithubReaction>(
      request,
      cursor ?? `${issuePath(ref)}/reactions?per_page=100`,
      signal,
    ),
  addPullReaction: async (
    ref: ForgePullRequestRef,
    content: GithubVote,
    signal: AbortSignal,
  ) =>
    (
      await request<GithubReaction>(`${issuePath(ref)}/reactions`, signal, {
        content,
      })
    ).data,
  removePullReaction: async (
    ref: ForgePullRequestRef,
    id: number,
    signal: AbortSignal,
  ) => {
    await request<void>(
      `${issuePath(ref)}/reactions/${id}`,
      signal,
      undefined,
      'DELETE',
    );
  },
});
