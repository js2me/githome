import { t } from '@/shared/lib/i18n';
import type { GitSnapshot } from '@/shared/lib/local-copies/sync';
import type {
  LocalCheckout,
  LocalCopyEntry,
} from '@/shared/lib/local-copies/types';

export interface CopyRow {
  entry: LocalCopyEntry;
  snapshot?: GitSnapshot;
  fetched?: string;
  error?: string;
  defaultBranch?: string | null;
  projectDefaultBranch?: string | null;
  sourceProjectId?: number;
}

export function sameEntry(left: LocalCopyEntry, right: LocalCopyEntry) {
  return (
    left.id === right.id &&
    left.connectionId === right.connectionId &&
    left.projectId === right.projectId &&
    left.path === right.path
  );
}

export function trackingRemote(checkout: LocalCheckout) {
  const name = checkout.tracking?.remote;
  if (!name || !/^[\w.-]+$/.test(name)) return;
  const remotes = checkout.remotes.filter((remote) => remote.name === name);
  return remotes.length === 1 ? remotes[0] : undefined;
}

export function canPull(row: CopyRow) {
  const upstream = row.snapshot?.upstream;
  return !!(
    row.fetched &&
    !row.error &&
    row.snapshot?.checkout.branch &&
    sameEntry(row.entry, row.snapshot.checkout.entry) &&
    trackingRemote(row.snapshot.checkout) &&
    row.snapshot.checkout.head &&
    !row.snapshot?.dirty &&
    upstream?.behind &&
    !upstream.ahead
  );
}

export function agentContext(rows: CopyRow[]) {
  return [
    t('sync.instructions'),
    ...rows.map(({ entry, snapshot, fetched, error }) =>
      JSON.stringify({
        directory: entry.path,
        projectId: entry.projectId,
        branch: snapshot?.checkout.branch,
        head: snapshot?.checkout.head,
        dirty: snapshot?.dirty,
        tracking: snapshot?.checkout.tracking,
        upstream: snapshot?.upstream?.sha,
        ahead: snapshot?.upstream?.ahead,
        behind: snapshot?.upstream?.behind,
        fetchedAt: fetched ?? null,
        error,
      }),
    ),
  ].join('\n');
}

export async function processCopies<T>(
  rows: readonly T[],
  run: (row: T) => Promise<void>,
  signal?: AbortSignal,
) {
  const queue = rows.values();
  async function worker() {
    for (const row of queue) {
      if (signal?.aborted) return;
      await run(row);
    }
  }
  await Promise.all(Array.from({ length: 3 }, worker));
}
