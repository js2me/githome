import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import type { AiLatestReview } from '@/shared/lib/ai/review-snapshot';
import type { AiReviewContext } from '@/shared/lib/ai/types';
import { checkAiAnchorInFile, locateAiThread } from '../anchors';
import {
  type AiThreadSnapshot,
  type AiThreadTarget,
  isSameAiAttachment,
  snapshotAiThread,
} from '../context';
import type { AiThreadRecord } from '../history';

export const sameAiRevision = (
  snapshot: AiThreadSnapshot,
  context: AiReviewContext,
) =>
  snapshot.revision === context.workspace.revision &&
  snapshot.baseRevision === context.baseRevision;

export function locateReviewThread(
  record: AiThreadRecord,
  { context, changes }: Pick<AiLatestReview, 'context' | 'changes'>,
) {
  const source = record.lastAttached ?? record.original;
  const locate = (snapshot: AiThreadSnapshot) => {
    const same = sameAiRevision(snapshot, context);
    if (!same && snapshot.anchor && (snapshot.diffTruncated || snapshot.legacy))
      return undefined;
    return locateAiThread(snapshot, changes, same);
  };
  return (
    locate(source) ??
    (!isSameAiAttachment(source, record.original) && record.original.anchor
      ? locate(record.original)
      : undefined)
  );
}

function relevantChange(source: AiThreadSnapshot, changes: ReviewFileChange[]) {
  const current = changes.filter(
    (change) => change.new_path === source.newPath,
  );
  if (current.length === 1) return current[0];
  if (current.length) return;
  const renames = changes.filter(
    (change) => change.renamed_file && change.old_path === source.newPath,
  );
  return renames.length === 1 ? renames[0] : undefined;
}

const notes: Partial<Record<NonNullable<AiThreadTarget['status']>, string>> = {
  moved:
    'The selected text matched exactly but moved to another line or file path.',
  changed:
    'The previous exact text did not match. Review the current file/diff and explain what changed without assuming the fragment was deleted.',
  missing:
    'The old fragment could not be located unambiguously in the new diff. Do not claim that it was removed from the file.',
  outsideDiff:
    'The checked file or exact selected text still exists in the current source, but the old selection did not match an anchor in the current diff.',
  inFile:
    'The exact previous fragment still exists in the current file. The diff is incomplete, so its position in the diff could not be verified.',
  removed:
    'The old file was explicitly deleted in this revision or the exact current commit did not contain it. Do not infer that its code vanished everywhere.',
  unknown:
    'The current source or diff could not be checked fully. Do not guess whether the old fragment was removed.',
};

async function determineDetachedStatus(
  source: AiThreadSnapshot,
  change: ReviewFileChange | undefined,
  filePath: string,
  { complete, loadHeadFile }: Pick<AiLatestReview, 'complete' | 'loadHeadFile'>,
): Promise<NonNullable<AiThreadTarget['status']>> {
  if (change?.deleted_file) return 'removed';
  if (!loadHeadFile) return complete ? 'missing' : 'unknown';
  const file = await loadHeadFile(filePath);
  if (file.status === 'missing') return complete ? 'removed' : 'unknown';
  if (file.status === 'found') {
    if (!source.anchor && !change && complete) return 'outsideDiff';
    if (source.anchor && !source.diffTruncated && !source.legacy) {
      const match = checkAiAnchorInFile(source.anchor, file.text);
      if (match === 'present') return complete ? 'outsideDiff' : 'inFile';
      if (match === 'absent') return 'changed';
    }
  }
  return complete ? 'missing' : 'unknown';
}

export async function resolveLatestAiTarget(
  record: AiThreadRecord,
  latest: AiLatestReview,
): Promise<AiThreadTarget> {
  const { context, changes, complete, readDiscussions } = latest;
  const same = sameAiRevision(record.latest, context);
  const source = record.lastAttached ?? record.original;
  const placement = locateReviewThread(record, latest);
  if (placement) {
    const current = snapshotAiThread(
      context,
      placement.change,
      placement.anchor,
    );
    const status =
      !same && placement.change.deleted_file
        ? 'removed'
        : same
          ? 'same'
          : placement.relocated
            ? 'moved'
            : !source.anchor && source.diff !== current.diff
              ? 'changed'
              : 'same';
    return {
      context,
      readDiscussions,
      snapshot: current,
      status,
      note: notes[status],
    };
  }

  const change = relevantChange(source, changes);
  const filePath = change?.new_path ?? source.newPath;
  const status = await determineDetachedStatus(source, change, filePath, {
    complete,
    loadHeadFile: latest.loadHeadFile,
  });
  const snapshot = change
    ? snapshotAiThread(context, change)
    : {
        revision: context.workspace.revision,
        baseRevision: context.baseRevision,
        repositoryUrl: context.workspace.repositoryUrl,
        oldPath: source.newPath,
        newPath: filePath,
        diff: '',
      };
  return { context, readDiscussions, snapshot, status, note: notes[status] };
}
