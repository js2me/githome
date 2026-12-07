import { CloudRequestError } from '@/shared/api/forge/cloud-client';
import type { ForgePage, ForgePullRequest } from '@/shared/api/forge/contracts';
import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import { getChangePatchStats } from '@/shared/lib/diff/parse-unified-diff';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { AiReviewContext } from './types';

export type AiHeadFile =
  | { status: 'found'; text: string }
  | { status: 'missing' | 'unknown' };

export interface AiLatestReview {
  context: AiReviewContext;
  changes: ReviewFileChange[];
  complete: boolean;
  loadHeadFile?: (path: string) => Promise<AiHeadFile>;
  readDiscussions?: (signal: AbortSignal) => Promise<string>;
  readPipeline?: (signal: AbortSignal) => Promise<string>;
}

export type LoadLatestAiReview = (
  signal: AbortSignal,
) => Promise<AiLatestReview>;

export const MAX_REVIEW_DIFF_PAGES = 30;
const MAX_FILE_CHARACTERS = 2 * 1024 * 1024;

export const cloudReviewHeadKey = ({
  revision,
  sourceBranch,
  state,
}: ForgePullRequest) =>
  JSON.stringify([
    revision?.head,
    revision?.base,
    revision?.headRepository,
    sourceBranch,
    state,
  ]);

export async function collectReviewDiff(
  load: (cursor?: string) => Promise<ForgePage<ReviewFileChange>>,
  signal: AbortSignal,
) {
  const changes: ReviewFileChange[] = [];
  const seen = new Set<string>();
  let cursor: string | undefined;
  for (let index = 0; index < MAX_REVIEW_DIFF_PAGES; index += 1) {
    signal.throwIfAborted();
    const page = await load(cursor);
    signal.throwIfAborted();
    changes.push(...page.items);
    cursor = page.nextCursor;
    if (!cursor) return { changes, reachedEnd: true };
    if (seen.has(cursor)) break;
    seen.add(cursor);
  }
  return { changes, reachedEnd: false };
}

export const hasCompleteReviewDiff = (
  changes: ReviewFileChange[],
  expectedFiles: number | undefined,
  reachedEnd: boolean,
) =>
  reachedEnd &&
  changes.length === expectedFiles &&
  new Set(changes.map((change) => change.new_path)).size === changes.length &&
  !changes.some((change) => {
    if (change.collapsed || change.too_large) return true;
    const patch = getChangePatchStats(change);
    return (
      (typeof change.added_lines === 'number' &&
        patch.additions < change.added_lines) ||
      (typeof change.removed_lines === 'number' &&
        patch.deletions < change.removed_lines)
    );
  });

export async function readCoherentReview<Head, Diff>(
  readHead: () => Promise<Head>,
  readDiff: (head: Head) => Promise<Diff>,
  revisionKey: (head: Head) => string,
  signal: AbortSignal,
): Promise<{ head: Head; diff: Diff }> {
  let head = await readHead();
  // A push can arrive during pagination. Never pair the fetched patches with
  // a different checkout. Retry once, then report a refresh failure.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    signal.throwIfAborted();
    const diff = await readDiff(head);
    const checked = await readHead();
    signal.throwIfAborted();
    if (revisionKey(head) === revisionKey(checked))
      return { head: checked, diff };
    head = checked;
  }
  throw new LocalizedError('review.couldNotLoadMergeRequestChanges');
}

export function isMissingFileResponse(error: unknown) {
  return (
    (error instanceof GitLabApiError || error instanceof CloudRequestError) &&
    error.status === 404
  );
}

export async function probeReviewHeadFile(
  readText: () => Promise<string | null>,
  confirmMissing: () => Promise<boolean>,
  signal: AbortSignal,
): Promise<AiHeadFile> {
  signal.throwIfAborted();
  try {
    const text = await readText();
    signal.throwIfAborted();
    // Do not use lossy/binary content or a partial huge preview as proof
    // that an old snippet was removed.
    return typeof text === 'string' &&
      text.length <= MAX_FILE_CHARACTERS &&
      !text.includes('\0') &&
      !text.includes('\uFFFD')
      ? { status: 'found', text }
      : { status: 'unknown' };
  } catch (error) {
    signal.throwIfAborted();
    if (isMissingFileResponse(error)) {
      try {
        const confirmed = await confirmMissing();
        signal.throwIfAborted();
        if (confirmed) return { status: 'missing' };
      } catch {
        signal.throwIfAborted();
      }
    }
    return { status: 'unknown' };
  }
}

export const requireAiReviewContext = (
  context: AiReviewContext | undefined,
) => {
  if (!context) throw new LocalizedError('review.fileVersionIsUnavailable');
  return context;
};
