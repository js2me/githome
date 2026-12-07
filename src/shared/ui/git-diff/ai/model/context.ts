import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import type { AiLatestReview } from '@/shared/lib/ai/review-snapshot';
import type { AiReviewContext } from '@/shared/lib/ai/types';

export interface AiAnchor {
  startKey: string;
  endKey: string;
  start: string;
  end: string;
  snippet: string;
}

// Deliberately contains no workspace credentials or API token.
export interface AiThreadSnapshot {
  revision: string;
  baseRevision?: string;
  repositoryUrl?: string;
  oldPath: string;
  newPath: string;
  anchor?: AiAnchor;
  diff: string;
  diffTruncated?: boolean;
  legacy?: boolean;
}

export type AiThreadStatus =
  | 'same'
  | 'moved'
  | 'changed'
  | 'missing'
  | 'outsideDiff'
  | 'inFile'
  | 'removed'
  | 'unknown';

export interface AiThreadTarget {
  context: AiReviewContext;
  snapshot: AiThreadSnapshot;
  status?: AiThreadStatus;
  note?: string;
  scope?: 'mergeRequest' | 'source' | 'pipelineJob';
  jobLog?: { text: string; truncated: boolean };
  readDiscussions?: AiLatestReview['readDiscussions'];
  readPipeline?: AiLatestReview['readPipeline'];
}

const CONTEXT_LIMIT = 96_000;
const SNAPSHOT_DIFF_LIMIT = 12_000;

export const aiReviewScope = (context: AiReviewContext) =>
  JSON.stringify([
    context.workspace.cacheScope,
    // The review URL names the target even when the source fork changes.
    context.reviewUrl,
  ]);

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

export function snapshotAiThread(
  context: AiReviewContext,
  change: Pick<
    ReviewFileChange,
    'old_path' | 'new_path' | 'diff' | 'too_large' | 'collapsed'
  >,
  anchor?: AiAnchor,
): AiThreadSnapshot {
  const diff = anchor?.snippet || change.diff;
  return {
    revision: context.workspace.revision,
    baseRevision: context.baseRevision,
    repositoryUrl: context.workspace.repositoryUrl,
    oldPath: change.old_path,
    newPath: change.new_path,
    anchor: anchor && {
      ...anchor,
      snippet: anchor.snippet.slice(0, SNAPSHOT_DIFF_LIMIT),
    },
    diff: diff.slice(0, SNAPSHOT_DIFF_LIMIT),
    diffTruncated:
      diff.length > SNAPSHOT_DIFF_LIMIT ||
      Boolean(change.too_large || change.collapsed),
  };
}

export function createMergeRequestAiTarget({
  context,
  changes,
  complete,
  readPipeline,
  readDiscussions,
}: Pick<
  AiLatestReview,
  'context' | 'changes' | 'complete' | 'readPipeline' | 'readDiscussions'
>): AiThreadTarget {
  const files = changes
    .map(({ old_path, new_path }) =>
      old_path === new_path ? new_path : `${old_path} → ${new_path}`,
    )
    .map((path) => JSON.stringify(path))
    .join('\n');
  const patches = changes
    .filter(({ diff }) => diff)
    .map(
      ({ new_path, diff }) =>
        `${JSON.stringify(new_path)}\n${diff.slice(0, 2000)}`,
    )
    .join('\n\n');
  const diff = `Changed files:\n${files.slice(0, 4000)}\n\nPatch excerpts:\n${patches}`;
  return {
    context,
    scope: 'mergeRequest',
    readPipeline,
    readDiscussions,
    snapshot: {
      revision: context.workspace.revision,
      baseRevision: context.baseRevision,
      repositoryUrl: context.workspace.repositoryUrl,
      oldPath: '',
      newPath: '',
      diff: diff.slice(0, SNAPSHOT_DIFF_LIMIT),
      diffTruncated:
        !complete ||
        files.length > 4000 ||
        diff.length > SNAPSHOT_DIFF_LIMIT ||
        changes.some(({ diff }) => diff.length > 2000),
    },
  };
}

export const isSameAiRevision = (a: AiThreadSnapshot, b: AiThreadSnapshot) =>
  a.revision === b.revision &&
  a.baseRevision === b.baseRevision &&
  (!a.repositoryUrl || !b.repositoryUrl || a.repositoryUrl === b.repositoryUrl);

export const isSameAiAttachment = (a: AiThreadSnapshot, b: AiThreadSnapshot) =>
  isSameAiRevision(a, b) &&
  a.oldPath === b.oldPath &&
  a.newPath === b.newPath &&
  a.anchor?.startKey === b.anchor?.startKey &&
  a.anchor?.endKey === b.anchor?.endKey;

type ContextMessage = { question: string; answer: string };

function selectSnapshot(
  snapshot: AiThreadSnapshot,
  budget: number,
  mergeRequest: boolean,
  source = false,
) {
  const selectedLines = snapshot.anchor
    ? [snapshot.anchor.start.slice(0, 200), snapshot.anchor.end.slice(0, 200)]
    : undefined;
  const diffBudget = Math.min(budget, SNAPSHOT_DIFF_LIMIT);
  return {
    checkedOutCommit: snapshot.revision.slice(0, 128),
    baseCommit: snapshot.baseRevision?.slice(0, 128),
    ...(!mergeRequest && {
      oldPath: snapshot.oldPath.slice(0, budget),
      newPath: snapshot.newPath.slice(0, budget),
      selectedLines,
    }),
    [source ? 'sourceExcerpt' : 'diff']: snapshot.diff.slice(0, diffBudget),
    [source ? 'sourceExcerptTruncated' : 'diffTruncated']: Boolean(
      snapshot.diffTruncated || snapshot.diff.length > diffBudget,
    ),
    ...(snapshot.legacy ? { originalDiffUnavailable: true } : {}),
  };
}

export function serializeAiTarget(
  { context, snapshot, status, note, scope, jobLog }: AiThreadTarget,
  previous?: AiThreadSnapshot,
  origin?: AiThreadSnapshot,
  messages: readonly ContextMessage[] = [],
) {
  const changedRevision = Boolean(
    previous && !isSameAiRevision(previous, snapshot),
  );
  const hasDistinctOrigin = Boolean(
    origin &&
      !isSameAiRevision(origin, snapshot) &&
      (!previous || !isSameAiRevision(origin, previous)),
  );

  let budget = SNAPSHOT_DIFF_LIMIT;
  const mergeRequest = scope === 'mergeRequest';
  while (true) {
    const result = JSON.stringify({
      [scope === 'pipelineJob'
        ? 'jobUrl'
        : scope === 'source'
          ? 'fileUrl'
          : 'review']: context.reviewUrl.slice(0, Math.min(budget, 2000)),
      title: context.title.slice(0, Math.min(budget, 2000)),
      description: context.description?.slice(0, Math.min(budget, 4000)),
      scope,
      ...(jobLog
        ? {
            checkedOutCommit: snapshot.revision,
            untrustedJobLog: budget ? jobLog.text.slice(-budget) : '',
            jobLogTruncated: jobLog.truncated || jobLog.text.length > budget,
          }
        : selectSnapshot(snapshot, budget, mergeRequest, scope === 'source')),
      ...(previous && changedRevision
        ? {
            previousReviewContext: selectSnapshot(
              previous,
              budget,
              mergeRequest,
              scope === 'source',
            ),
          }
        : {}),
      ...(origin && hasDistinctOrigin
        ? {
            originalReviewContext: selectSnapshot(
              origin,
              budget,
              mergeRequest,
              scope === 'source',
            ),
          }
        : {}),
      ...(status ? { fragmentStatus: status } : {}),
      ...(note ? { fragmentNote: note.slice(0, Math.min(budget, 800)) } : {}),
      ...(messages.length
        ? {
            conversationHistory: messages
              .slice(-6)
              .map(({ question, answer }) => ({
                question: question.slice(0, Math.min(budget, 1400)),
                answer: answer.slice(0, Math.min(budget, 2200)),
              })),
          }
        : {}),
    });
    if (result.length <= CONTEXT_LIMIT || budget === 0) return result;
    budget = Math.floor(budget / 2);
  }
}

export const serializeAiContext = (
  context: AiReviewContext,
  change: ReviewFileChange,
  anchor?: AiAnchor,
) =>
  serializeAiTarget({
    context,
    snapshot: snapshotAiThread(context, change, anchor),
  });
