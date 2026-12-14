import type { GitLabMergeRequestChangeDC } from '../../data-contracts';
import { gitlabConnectionKey } from '../core/keys';

type Connection = Parameters<typeof gitlabConnectionKey>[0];

export interface ReviewDiffSnapshot {
  revision: string;
  scope: string;
  changes: GitLabMergeRequestChangeDC[];
  complete: boolean;
  headRef?: string;
  baseRef?: string;
}

export const mergeRequestDiffScope = (
  connection: Connection,
  projectId: number,
  iid: number,
) => JSON.stringify([...gitlabConnectionKey(connection), projectId, iid]);

export const mergeRequestChangesKey = (
  connection: Connection,
  revision: string,
) =>
  [
    'merge-request-changes',
    ...gitlabConnectionKey(connection),
    revision,
  ] as const;

// The v1 offline store already contains the MR identity and refs in the key.
// Never substitute a historical version or attach an old patch to a new head.
export function savedReviewDiff(
  hash: string,
  data: unknown,
): ReviewDiffSnapshot | null {
  if (!hash.startsWith('["merge-request-changes",')) return null;
  const snapshot = data as Partial<ReviewDiffSnapshot> | null;
  if (!snapshot?.complete || !Array.isArray(snapshot.changes)) return null;
  try {
    const [, id, url, credentials, revision] = JSON.parse(hash);
    const [scope, [kind, latest]] = JSON.parse(revision);
    const [, , , projectId, iid] = JSON.parse(scope);
    if (
      kind !== 'latest' ||
      scope !== JSON.stringify([id, url, credentials, projectId, iid])
    )
      return null;
    const [base, start, head] = latest.startsWith('[')
      ? JSON.parse(latest)
      : [];
    // Older GitLab responses may only provide the commit SHA or updated_at.
    const sha = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(latest)
      ? latest
      : undefined;
    return {
      revision,
      scope,
      changes: snapshot.changes,
      complete: true,
      headRef: head || sha,
      baseRef: base || start,
    };
  } catch {
    return null;
  }
}
