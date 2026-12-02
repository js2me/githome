import type { ForgeConnection } from '@/shared/api/forge/connection';
import type {
  ForgePullRequest,
  ForgePullRequestRef,
} from '@/shared/api/forge/contracts';
import type { GithubAdapter } from '@/shared/api/github';
import { createAiReviewContext } from '../review-context';
import {
  type AiLatestReview,
  cloudReviewHeadKey,
  collectReviewDiff,
  hasCompleteReviewDiff,
  isMissingFileResponse,
  probeReviewHeadFile,
  readCoherentReview,
  requireAiReviewContext,
} from '../review-snapshot';

export async function loadLatestGithubAiReview(
  connection: ForgeConnection,
  github: GithubAdapter,
  resource: ForgePullRequestRef,
  signal: AbortSignal,
  publish?: (head: ForgePullRequest) => void,
): Promise<AiLatestReview> {
  const { head, diff } = await readCoherentReview(
    () => github.getPullRequest(resource, signal),
    () =>
      collectReviewDiff(
        (cursor) => github.listChanges(resource, cursor, signal),
        signal,
      ),
    cloudReviewHeadKey,
    signal,
  );
  const context = requireAiReviewContext(
    createAiReviewContext({
      connection,
      repository: resource.repositoryId,
      number: resource.number,
      revision: head.revision?.head,
      baseRevision: head.revision?.base,
      title: head.title,
      description: head.description,
      reviewUrl: head.webUrl,
      sourceRepository: head.revision?.headRepository,
      sourceBranch: head.sourceBranch,
      canPush: head.state === 'open' && Boolean(head.revision?.headRepository),
    }),
  );
  const repository = head.revision?.headRepository ?? resource.repositoryId;
  const sha = context.workspace.revision;
  publish?.(head);
  return {
    context,
    changes: diff.changes,
    complete: hasCompleteReviewDiff(
      diff.changes,
      head.changedFiles,
      diff.reachedEnd,
    ),
    loadHeadFile: (path) =>
      probeReviewHeadFile(
        async () =>
          (await github.getCommitFile(repository, path, sha, signal)).text,
        async () => {
          // getCommitFile can also throw 404 when the contents metadata
          // exists but the corresponding blob preview isn't accessible.
          try {
            await github.getFileBlobId(repository, path, sha, signal);
            return false;
          } catch (error) {
            if (!isMissingFileResponse(error)) throw error;
            return Boolean(await github.getCommitTree(repository, sha, signal));
          }
        },
        signal,
      ),
  };
}
