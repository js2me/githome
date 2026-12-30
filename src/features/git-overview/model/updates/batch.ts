import { observable, runInAction } from '@xmob/core';
import {
  LocalCopyUiError,
  localError,
  unwrapLocal,
} from '@/features/local-copies/model/context';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { SettingsStore } from '@/shared/lib/gitlab/connection/settings';
import { t } from '@/shared/lib/i18n';
import type { GitSnapshot, LocalSyncApi } from '@/shared/lib/local-copies/sync';
import { type CopyRow, canPull, processCopies } from '../overview';

export function verifiedCheckout(
  row: CopyRow,
  next: GitSnapshot,
  pulled = false,
) {
  const previous = row.snapshot;
  if (!previous?.upstream || previous.upstream.sha !== next.upstream?.sha)
    return false;
  const expected = pulled
    ? { ...previous.checkout, head: previous.upstream.sha }
    : previous.checkout;
  return JSON.stringify(expected) === JSON.stringify(next.checkout);
}

type Scope = Pick<GitLabConnection, 'id' | 'gitlabUrl' | 'credentialsRevision'>;
export const sameScope = (a: Scope, b: Scope) =>
  a.id === b.id &&
  a.gitlabUrl === b.gitlabUrl &&
  a.credentialsRevision === b.credentialsRevision;

// A confirmed fast-forward belongs to the account, even if its tab unmounts.
// Hold its report until the next visit, without keeping the credential itself.
const pending = new WeakMap<SettingsStore, Map<string, PullBatch>>();

export function currentBatch(settings: SettingsStore) {
  const account = settings.activeConnection;
  const job = account && pending.get(settings)?.get(account.id);
  return account && job && sameScope(job.scope, account) ? job : null;
}

export class PullBatch {
  @observable accessor completed = 0;
  readonly scope: Scope;
  readonly done: Promise<CopyRow[]>;
  private readonly results: CopyRow[] = [];
  readonly total: number;

  constructor(
    private readonly settings: SettingsStore,
    rows: CopyRow[],
    sync: LocalSyncApi['sync'],
  ) {
    const { id, gitlabUrl, credentialsRevision } = settings.activeConnection!;
    this.scope = { id, gitlabUrl, credentialsRevision };
    this.total = rows.length;
    const batches = pending.get(settings) ?? new Map<string, PullBatch>();
    batches.set(id, this);
    pending.set(settings, batches);
    this.done = processCopies(rows, async (row) => {
      const next = await this.update(row, sync);
      this.results.push(next);
      runInAction(() => {
        this.completed++;
      });
    }).then(() => this.results);
  }

  acknowledge() {
    const batches = pending.get(this.settings);
    if (batches?.get(this.scope.id) === this) batches.delete(this.scope.id);
  }

  private async update(
    row: CopyRow,
    sync: LocalSyncApi['sync'],
  ): Promise<CopyRow> {
    const { entry, snapshot } = row;
    const changed = { entry, error: t('localCopies.checkoutChanged') };
    if (
      !canPull(row) ||
      !snapshot?.upstream ||
      entry.connectionId !== this.scope.id ||
      !this.settings.connections.some((account) =>
        sameScope(account, this.scope),
      )
    )
      return changed;
    try {
      const updated = unwrapLocal(
        await sync(entry.id, {
          kind: 'pull',
          expected: snapshot.checkout,
          sha: snapshot.upstream.sha,
        }),
      );
      return verifiedCheckout(row, updated, true)
        ? { ...row, snapshot: updated }
        : { ...changed, snapshot: updated };
    } catch (error) {
      return {
        entry,
        // A filter refusal happens before the checkout changes. Keep it visible
        // in Incoming, but drop verification until the user explicitly fetches.
        ...(error instanceof LocalCopyUiError &&
          error.key === 'localCopies.checkoutFilter' && { snapshot }),
        error:
          error instanceof LocalCopyUiError
            ? localError(error)
            : t('sync.failed'),
      };
    }
  }
}
