import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { loadRevisionPatch } from '../../repository/compare/patch/load';
import { readPushRepository } from '../versions/compare-pushes';
import { getGitLabPatch, type PatchTarget } from './gitlab';

export function loadRequestedPatch(
  connection: GitLabConnection,
  target: PatchTarget,
  change: ReviewFileChange,
  signal: AbortSignal,
) {
  const { base, head, sourceProjectId, projectId } = target;
  return loadRevisionPatch(
    connection,
    {
      base,
      head,
      read: (_ref, read) =>
        readPushRepository(sourceProjectId, projectId, read),
      // A comparison between pushes isn't a patch for either individual version.
      remotePatch: target.comparison
        ? undefined
        : (cancel) => getGitLabPatch(connection, target, change, cancel),
    },
    change,
    signal,
  );
}
