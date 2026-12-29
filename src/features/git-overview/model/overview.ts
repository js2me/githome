import { t } from '@/shared/lib/i18n';
import type { GitSnapshot } from '@/shared/lib/local-copies/sync';
import type { LocalCopyEntry } from '@/shared/lib/local-copies/types';

export interface CopyRow {
  entry: LocalCopyEntry;
  snapshot?: GitSnapshot;
  fetched?: string;
  error?: string;
  defaultBranch?: string | null;
}

export function canPull(row: CopyRow) {
  const upstream = row.snapshot?.upstream;
  return !!(
    row.fetched &&
    !row.error &&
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
  signal: AbortSignal,
) {
  const queue = rows.values();
  async function worker() {
    for (const row of queue) {
      if (signal.aborted) return;
      await run(row);
    }
  }
  await Promise.all(Array.from({ length: 3 }, worker));
}
