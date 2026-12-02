import type { BitbucketAdapter } from '@/shared/api/bitbucket';
import type { ForgeConnection } from '@/shared/api/forge/connection';
import type {
  ForgePullRequest,
  ForgePullRequestRef,
} from '@/shared/api/forge/contracts';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { createAiReviewContext } from '../review-context';
import {
  type AiLatestReview,
  probeReviewHeadFile,
  requireAiReviewContext,
} from '../review-snapshot';

export async function loadLatestBitbucketAiReview(
  connection: ForgeConnection,
  bitbucket: BitbucketAdapter,
  resource: ForgePullRequestRef,
  signal: AbortSignal,
  publish?: (head: ForgePullRequest) => void,
): Promise<AiLatestReview> {
  const request = await bitbucket.getPullRequest(resource, signal);
  const revision = request.revision;
  if (!revision) throw new LocalizedError('review.fileVersionIsUnavailable');
  const repository = revision.headRepository ?? resource.repositoryId;
  const [head, base] = await Promise.all([
    bitbucket.resolveCommitHash(repository, revision.head, signal),
    bitbucket.resolveCommitHash(resource.repositoryId, revision.base, signal),
  ]);
  const context = requireAiReviewContext(
    createAiReviewContext({
      connection,
      repository: resource.repositoryId,
      number: resource.number,
      revision: head,
      // Keep the displayed revision identity when Bitbucket reports a short
      // base hash. The actual diff below is still pinned to both full hashes.
      baseRevision: revision.base,
      title: request.title,
      description: request.description,
      reviewUrl: request.webUrl,
      sourceRepository: revision.headRepository,
      sourceBranch: request.sourceBranch,
      canPush: request.state === 'open' && Boolean(revision.headRepository),
    }),
  );
  const changes = await bitbucket.listChanges(
    resource,
    { ...revision, head, base },
    signal,
  );
  signal.throwIfAborted();
  publish?.(request);
  return {
    context,
    changes,
    // This endpoint returns just the patch stream, with no independent
    // total to prove that a missing file wasn't omitted.
    complete: false,
    loadHeadFile: (path) =>
      probeReviewHeadFile(
        () => bitbucket.getSourceText(repository, path, head, signal),
        async () =>
          (await bitbucket.getCommitHash(repository, head, signal)) === head,
        signal,
      ),
  };
}
