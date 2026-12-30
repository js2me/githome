import type { GitOperation } from '../../../src/shared/lib/local-copies/sync';
import type { LocalCopyEntry } from '../../../src/shared/lib/local-copies/types';
import { inspectCheckout } from '../checkout';
import { git, line, LocalCopyError, filterOverrides } from '../git';
import { fetchTracking } from './fetch';
import { checkCheckoutFilters } from './filters';
import { snapshot, safeOptions, upstreamSha } from './status';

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
      const branch = operation.kind === 'switch' || operation.kind === 'delete'
        ? state.branches.find(
            (item) => item.name === operation.branch && item.sha === operation.sha,
          )
        : undefined;
      if (operation.kind === 'pull') {
        if (
          !checkout.branch || !upstream || upstream.sha !== operation.sha ||
          upstream.ahead || !upstream.behind
        )
          throw new LocalCopyError('checkoutChanged');
        await checkCheckoutFilters(root, checkout.head, upstream.sha, overrides);
      } else if (operation.kind === 'switch' && branch) {
        await checkCheckoutFilters(root, checkout.head, branch.sha, overrides);
      }
      if (JSON.stringify(await inspectCheckout(entry)) !== JSON.stringify(checkout))
        throw new LocalCopyError('checkoutChanged');
      if (operation.kind === 'pull') {
        // A concurrent fetch may have advanced the tracking ref during preflight.
        if (await upstreamSha(root) !== operation.sha) throw new LocalCopyError('checkoutChanged');
        // A per-branch --squash would stage the changes and leave HEAD behind.
        await git(
          root,
          [
            'merge', '--ff-only', '--no-squash', '--no-autostash',
            '--no-overwrite-ignore', '--', operation.sha,
          ],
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
        if (!branch || branch.inUse || branch.name === checkout.branch || branch.name.startsWith('-'))
          throw new LocalCopyError('checkoutChanged');
        if (operation.kind === 'delete' && operation.syncedHead !== undefined) {
          if (
            !checkout.tracking || checkout.tracking.branch !== checkout.branch ||
            operation.syncedHead !== checkout.head ||
            upstream?.sha !== checkout.head || upstream.ahead || upstream.behind ||
            await upstreamSha(root) !== checkout.head
          ) throw new LocalCopyError('checkoutChanged');
        }
        // inspectCheckout only covers HEAD. Re-read the exact target ref as
        // close to the mutation as possible, including its current ancestry.
        const target = await git(root, [
          'for-each-ref',
          ...(operation.kind === 'delete' ? ['--merged=' + checkout.head] : []),
          '--format=%(objectname)%00%(symref)',
          'refs/heads/' + branch.name,
        ]);
        if (line(target) !== branch.sha + '\0') throw new LocalCopyError('checkoutChanged');
        if (operation.kind === 'switch') {
          await git(root, ['switch', '--no-guess', '--no-overwrite-ignore', '--', branch.name], {
            overrides,
          });
        } else if (
          operation.kind === 'delete' &&
          branch.merged &&
          checkout.branch &&
          checkout.tracking &&
          checkout.remotes.filter((remote) => remote.name === checkout.tracking?.remote).length === 1
        ) {
          await git(root, ['branch', '-d', '--', branch.name], { overrides });
        } else throw new LocalCopyError('checkoutChanged');
      }
    }
    return snapshot(entry);
  } finally {
    running.delete(root);
  }
}
