import type { GitOperation } from '../../../src/shared/lib/local-copies/sync';
import type { LocalCopyEntry } from '../../../src/shared/lib/local-copies/types';
import { inspectCheckout } from '../checkout';
import { git, LocalCopyError, filterOverrides } from '../git';
import { fetchTracking } from './fetch';
import { snapshot, safeOptions } from './status';

const running = new Set<string>();

export async function syncCheckout(entry: LocalCopyEntry, operation: GitOperation) {
  const root = entry.path;
  if (running.has(root)) throw new LocalCopyError('checkoutChanged');
  running.add(root);
  try {
    const state = await snapshot(entry);
    if (operation.kind === 'status') return state;
    const { checkout, upstream } = state;
    if (JSON.stringify(operation.expected) !== JSON.stringify(checkout))
      throw new LocalCopyError('checkoutChanged');
    if (operation.kind === 'fetch') {
      await fetchTracking(checkout, operation.request);
    } else {
      if (!checkout.head || state.dirty) throw new LocalCopyError('checkoutChanged');
      const overrides = [
        ...safeOptions,
        ...(await filterOverrides(root)),
        '-c',
        'merge.autoStash=false',
      ];
      if (JSON.stringify(await inspectCheckout(entry)) !== JSON.stringify(checkout))
        throw new LocalCopyError('checkoutChanged');
      if (operation.kind === 'pull') {
        if (!upstream || upstream.sha !== operation.sha || upstream.ahead || !upstream.behind)
          throw new LocalCopyError('checkoutChanged');
        await git(
          root,
          ['merge', '--ff-only', '--no-autostash', '--no-overwrite-ignore', '--', upstream.sha],
          { overrides },
        );
      } else if (operation.kind === 'create') {
        const name = operation.branch;
        if (
          typeof name !== 'string' ||
          !name ||
          name.startsWith('-') ||
          name === 'HEAD' ||
          operation.sha !== checkout.head
        )
          throw new LocalCopyError('checkoutChanged');
        await git(root, ['check-ref-format', 'refs/heads/' + name]);
        await git(
          root,
          ['switch', '--no-track', '--no-overwrite-ignore', '-c', name, checkout.head],
          { overrides },
        );
      } else {
        const branch = state.branches.find(
          (item) => item.name === operation.branch && item.sha === operation.sha,
        );
        if (!branch || branch.name === checkout.branch || branch.name.startsWith('-'))
          throw new LocalCopyError('checkoutChanged');
        if (operation.kind === 'switch') {
          await git(root, ['switch', '--no-guess', '--no-overwrite-ignore', '--', branch.name], {
            overrides,
          });
        } else if (operation.kind === 'delete' && branch.merged && checkout.branch) {
          await git(root, ['branch', '-d', '--', branch.name], { overrides });
        } else throw new LocalCopyError('checkoutChanged');
      }
    }
    return snapshot(entry);
  } finally {
    running.delete(root);
  }
}
