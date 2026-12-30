import type { GitLabMergeRequestVersionDC } from '@/shared/api/gitlab/data-contracts';
import type { PushComparison } from '@/shared/api/gitlab/endpoints/merge-requests/versions/compare-pushes';

const fullSha = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i;

// URL values are MR version IDs. Resolve both against the server's own list,
// never accepting a ref or branch supplied directly by a link.
export function resolvePushComparison(
  versions: readonly GitLabMergeRequestVersionDC[],
  fromId: number,
  toId: number | null,
  sourceProjectId: number,
): PushComparison | undefined {
  if (fromId === toId || !toId || sourceProjectId <= 0) return;
  const from = versions.find(
    (version) => version.id === fromId,
  )?.head_commit_sha;
  const to = versions.find((version) => version.id === toId)?.head_commit_sha;
  if (!from || !to || !fullSha.test(from) || !fullSha.test(to)) return;
  return { from, to, fromId, toId, sourceProjectId };
}

export function readComparisonId(value?: string | null) {
  if (value == null) return null;
  const id = Number(value);
  // Invalid comparison links must not silently display the current MR.
  return /^[1-9]\d*$/.test(value) && Number.isSafeInteger(id) ? id : -1;
}
