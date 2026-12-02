import type { CloudRequest } from '@/shared/api/forge/cloud-client';
import type {
  ForgePullRequestRef,
  ForgeReviewRevision,
} from '@/shared/api/forge/contracts';
import type { CreateDiffCommentInput } from '@/shared/api/forge/review-contracts';
import type { Comment } from '../comment';
import { fetchBitbucketPage } from '../page';
import { commentsPath, repositoryPath } from '../paths';
import { getBitbucketCommitHash, resolveBitbucketCommitHash } from './commit';
import { parseBitbucketDiff } from './diff';
import { bitbucketInlinePayload } from './discussions';

const specFor = ({ head, base }: ForgeReviewRevision) =>
  `${encodeURIComponent(head)}..${encodeURIComponent(base)}`;

export const createBitbucketReviewApi = (request: CloudRequest) => ({
  getCommitHash: (repository: string, hash: string, signal: AbortSignal) =>
    getBitbucketCommitHash(request, repository, hash, signal),
  resolveCommitHash: (repository: string, hash: string, signal: AbortSignal) =>
    resolveBitbucketCommitHash(request, repository, hash, signal),
  listChanges: async (
    ref: ForgePullRequestRef,
    revision: ForgeReviewRevision,
    signal: AbortSignal,
  ) => {
    // Bitbucket's topic diff takes source first, target second.
    const { data } = await request<string>(
      `${repositoryPath(ref.repositoryId)}/diff/${specFor(revision)}?topic=true`,
      signal,
      undefined,
      'GET',
      'text',
    );
    return parseBitbucketDiff(data);
  },
  listReviewComments: async (ref: ForgePullRequestRef, signal: AbortSignal) => {
    let url: string | undefined = `${commentsPath(ref)}?pagelen=100`;
    const seen = new Set<string>();
    const comments: Comment[] = [];
    while (url && !seen.has(url)) {
      seen.add(url);
      const page: { values: Comment[]; next?: string } =
        await fetchBitbucketPage<Comment>(request, url, signal);
      comments.push(...page.values);
      url = page.next;
    }
    return comments;
  },
  addInlineComment: async (
    ref: ForgePullRequestRef,
    input: CreateDiffCommentInput,
    signal: AbortSignal,
  ) =>
    (
      await request<Comment>(
        commentsPath(ref),
        signal,
        bitbucketInlinePayload(input),
      )
    ).data,
  replyToInlineComment: async (
    ref: ForgePullRequestRef,
    id: string,
    body: string,
    signal: AbortSignal,
  ) =>
    (
      await request<Comment>(commentsPath(ref), signal, {
        content: { raw: body.trim() },
        parent: { id: Number(id) },
      })
    ).data,
  getMergeBase: async (
    repository: string,
    revision: ForgeReviewRevision,
    signal: AbortSignal,
  ) =>
    (
      await request<{ hash: string }>(
        `${repositoryPath(repository)}/merge-base/${specFor(revision)}`,
        signal,
      )
    ).data.hash,
  getSourceText: async (
    repository: string,
    path: string,
    commit: string,
    signal: AbortSignal,
  ) =>
    (
      await request<string>(
        `${repositoryPath(repository)}/src/${encodeURIComponent(commit)}/${path.split('/').map(encodeURIComponent).join('/')}`,
        signal,
        undefined,
        'GET',
        'text',
      )
    ).data,
});
