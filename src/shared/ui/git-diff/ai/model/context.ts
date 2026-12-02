import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import type { AiReviewContext } from '@/shared/lib/ai/types';

export interface AiAnchor {
  startKey: string;
  endKey: string;
  start: string;
  end: string;
  snippet: string;
}

export const aiReviewKey = (context: AiReviewContext) =>
  JSON.stringify([
    context.workspace.cacheScope,
    context.workspace.repositoryUrl,
    context.workspace.revision,
    context.baseRevision,
    context.reviewUrl,
  ]);

export const aiThreadKey = (
  context: AiReviewContext,
  change: ReviewFileChange,
  anchor?: AiAnchor,
) =>
  JSON.stringify([
    aiReviewKey(context),
    change.old_path,
    change.new_path,
    anchor?.startKey,
    anchor?.endKey,
  ]);

export function serializeAiContext(
  context: AiReviewContext,
  change: ReviewFileChange,
  anchor?: AiAnchor,
) {
  const description = context.description?.slice(0, 4000);
  const diff = anchor?.snippet || change.diff;
  const prefix = {
    review: context.reviewUrl.slice(0, 2000),
    title: context.title.slice(0, 2000),
    description,
    checkedOutCommit: context.workspace.revision,
    baseCommit: context.baseRevision,
    oldPath: change.old_path.slice(0, 1000),
    newPath: change.new_path.slice(0, 1000),
    selectedLines: anchor ? [anchor.start, anchor.end] : undefined,
  };

  // JSON escaping can also expand the payload. Keep the transported data bounded.
  let limit = Math.min(diff.length, 32_000);
  while (true) {
    const value = JSON.stringify({
      ...prefix,
      diff: diff.slice(0, limit),
      diffTruncated:
        limit < diff.length || Boolean(change.too_large || change.collapsed),
    });
    if (value.length <= 96_000 || limit === 0) return value;
    limit = Math.floor(limit / 2);
  }
}
