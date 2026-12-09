import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import {
  buildDeletedFileUnifiedDiff,
  buildNewFileUnifiedDiff,
} from '../build-synthetic-diff';
import { buildModifiedPatch } from './modified-patch';

export const reconstructFilePatch = async (
  change: ReviewFileChange,
  baseRef: string | null | undefined,
  headRef: string | null | undefined,
  loadFile: (path: string, ref: string) => Promise<string>,
  signal: AbortSignal,
) => {
  if (change.new_file && headRef) {
    const content = await loadFile(change.new_path, headRef);
    signal.throwIfAborted();
    return buildNewFileUnifiedDiff(change.new_path, content);
  }
  if (change.deleted_file && baseRef) {
    const content = await loadFile(change.old_path, baseRef);
    signal.throwIfAborted();
    return buildDeletedFileUnifiedDiff(change.old_path, content);
  }
  if (headRef && baseRef) {
    const [oldContent, newContent] = await Promise.all([
      loadFile(change.old_path, baseRef),
      loadFile(change.new_path, headRef),
    ]);
    return buildModifiedPatch(
      [change.old_path, change.new_path, oldContent, newContent],
      signal,
    );
  }
};
