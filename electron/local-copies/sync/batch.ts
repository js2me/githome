import { randomUUID } from 'node:crypto';
import type { LocalDiscovery } from '../../../src/shared/lib/local-copies/sync';
import type { LocalCheckout } from '../../../src/shared/lib/local-copies/types';
import { checkoutRoot, inspectCheckout } from '../checkout';
import { LocalCopyError } from '../git';
import type { LocalCopyStore } from '../store';
import { findRoots } from './discovery/roots';

const lifetime = 10 * 60_000;

export class CheckoutBatch {
  private pending = new Map<string, LocalCheckout>();
  private expires = 0;

  constructor(private readonly store: LocalCopyStore) {}

  private begin(connectionId: string) {
    if (typeof connectionId !== 'string' || !connectionId.trim())
      throw new LocalCopyError('gitFailed');
    this.pending = new Map();
    this.expires = 0;
    return this.pending;
  }

  async pick(connectionId: string, choose: () => Promise<string[]>) {
    const pending = this.begin(connectionId);
    return this.collect(connectionId, pending, await choose());
  }

  async find(
    connectionId: string,
    choose: () => Promise<string | undefined>,
  ): Promise<LocalDiscovery | null> {
    const pending = this.begin(connectionId);
    const selected = await choose();
    if (!selected) return null;
    const { root, paths, skipped, limited } = await findRoots(selected);
    const checkouts = await this.collect(connectionId, pending, paths, true);
    return { root, checkouts, limited, skipped: skipped + paths.length - checkouts.length };
  }

  private async collect(
    connectionId: string,
    pending: Map<string, LocalCheckout>,
    paths: string[],
    discovered = false,
  ) {
    if (this.pending !== pending) throw new LocalCopyError('checkoutChanged');
    if (!paths.length) return [];

    // Bound the number of simultaneous Git processes even for a large selection.
    const results: LocalCheckout[] = [];
    let firstError: unknown;
    let cursor = 0;
    const worker = async () => {
      while (cursor < paths.length && pending === this.pending) {
        const index = cursor++;
        try {
          const path = await checkoutRoot(paths[index]);
          // A disappeared or replaced checkout must not implicitly grant
          // access to an ancestor, or to a symlink target outside the scan.
          if (discovered && path !== paths[index]) continue;
          results[index] = await inspectCheckout({
            path,
            connectionId,
            id: randomUUID(),
            projectId: 0,
          });
        } catch (error) {
          firstError ??= error;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, paths.length) }, worker));
    if (this.pending !== pending) throw new LocalCopyError('checkoutChanged');
    const seen = new Set<string>();
    for (const checkout of results) {
      if (!checkout || seen.has(checkout.entry.path)) continue;
      seen.add(checkout.entry.path);
      pending.set(checkout.entry.id, checkout);
    }
    if (
      !pending.size &&
      (!discovered || (firstError instanceof LocalCopyError && firstError.code === 'gitMissing'))
    )
      throw firstError ?? new LocalCopyError('notRepository');
    this.expires = Date.now() + lifetime;
    return [...pending.values()];
  }

  async register(id: string, projectId: number, connectionId: string) {
    const selected = this.pending.get(id);
    if (
      !selected ||
      selected.entry.connectionId !== connectionId ||
      !Number.isSafeInteger(projectId) ||
      projectId < 1 ||
      Date.now() >= this.expires
    )
      throw new LocalCopyError('checkoutChanged');

    const current = await inspectCheckout(selected.entry);
    // A second chooser or registration may have replaced this selection while Git ran.
    if (
      this.pending.get(id) !== selected ||
      Date.now() >= this.expires ||
      JSON.stringify(current) !== JSON.stringify(selected)
    )
      throw new LocalCopyError('checkoutChanged');
    const entry = this.store.register({ connectionId, projectId }, selected.entry.path);
    this.pending.delete(id);
    return entry;
  }
}
