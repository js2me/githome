import { randomUUID } from 'node:crypto';
import type { LocalCheckout } from '../../../src/shared/lib/local-copies/types';
import { checkoutRoot, inspectCheckout } from '../checkout';
import { LocalCopyError } from '../git';
import type { LocalCopyStore } from '../store';

const lifetime = 10 * 60_000;

export class CheckoutBatch {
  private pending = new Map<string, LocalCheckout>();
  private expires = 0;

  constructor(private readonly store: LocalCopyStore) {}

  async pick(connectionId: string, choose: () => Promise<string[]>) {
    if (typeof connectionId !== 'string' || !connectionId.trim())
      throw new LocalCopyError('gitFailed');
    const pending = new Map<string, LocalCheckout>();
    this.pending = pending;
    const paths = await choose();
    if (!paths.length) return [];

    // Bound the number of simultaneous Git processes even for a large selection.
    const results: LocalCheckout[] = [];
    let firstError: unknown;
    let cursor = 0;
    const worker = async () => {
      while (cursor < paths.length) {
        const index = cursor++;
        try {
          const path = await checkoutRoot(paths[index]);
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
    if (!pending.size) throw firstError ?? new LocalCopyError('notRepository');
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
