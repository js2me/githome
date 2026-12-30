import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { LocalFetchRequest } from '../../../src/shared/lib/local-copies/sync';
import type { LocalCheckout, LocalRemote } from '../../../src/shared/lib/local-copies/types';
import { parseLocalRemote } from '../../../src/shared/lib/local-copies/remote';
import { runGit } from '../../ai/workspace/git';
import { inspectCheckout } from '../checkout';
import { resolveClone } from '../clone/clone';
import { git, line, LocalCopyError } from '../git';
import { safeOptions } from './status';

function matchesRemote(remote: LocalRemote, target: LocalRemote, request: LocalFetchRequest) {
  if (remote.transport === 'web')
    return remote.origin === target.origin && remote.path === target.path;
  // A relative GitLab web installation need not prefix its SSH clone paths.
  if (remote.path !== target.path && remote.path !== request.projectPath) return false;
  if (!request.sshUrl) return remote.host === target.host && remote.port === '22';
  const ssh = parseLocalRemote('', request.sshUrl);
  return (
    ssh?.transport === 'ssh' &&
    remote.host === ssh.host &&
    remote.port === ssh.port &&
    remote.path === ssh.path
  );
}

export function fetchTarget(checkout: LocalCheckout, request: LocalFetchRequest) {
  const { tracking, entry } = checkout;
  const { url } = resolveClone(request);
  const target = parseLocalRemote('', url);
  const matches = checkout.remotes.filter((remote) => remote.name === tracking?.remote);
  if (
    !tracking ||
    !target ||
    !checkout.branch ||
    !checkout.head ||
    request.connectionId !== entry.connectionId ||
    request.projectId !== entry.projectId ||
    matches.length !== 1 ||
    !matchesRemote(matches[0], target, request) ||
    !/^[\w.-]+$/.test(tracking.remote)
  )
    throw new LocalCopyError('checkoutChanged');
  return {
    url,
    source: 'refs/heads/' + tracking.branch,
    destination: 'refs/remotes/' + tracking.remote + '/' + tracking.branch,
  };
}

async function trackingState(checkout: LocalCheckout, destination: string) {
  const root = checkout.entry.path;
  const [upstream, symbolic, previous, dir, folder] = await Promise.all([
    git(root, ['for-each-ref', '--format=%(upstream)', 'refs/heads/' + checkout.branch]),
    git(root, ['symbolic-ref', '-q', destination], { allowMissing: true }),
    git(root, ['rev-parse', '--verify', '--quiet', '--end-of-options', destination], {
      allowMissing: true,
    }),
    git(root, ['rev-parse', '--path-format=absolute', '--git-path', 'objects']),
    stat(root, { bigint: true }),
  ]);
  const objects = line(dir);
  if (line(upstream) !== destination || symbolic || /[\r\n]/.test(objects))
    throw new LocalCopyError('checkoutChanged');
  const storage = await stat(objects, { bigint: true });
  return {
    objects,
    previous: line(previous),
    folder: [folder.dev, folder.ino, storage.dev, storage.ino].join(':'),
  };
}

// Keep credentials away from the checkout's config, helpers, hooks and URL rewrites.
export async function fetchTracking(checkout: LocalCheckout, request: LocalFetchRequest) {
  const { url, source, destination } = fetchTarget(checkout, request);
  const root = checkout.entry.path;
  await git(root, ['check-ref-format', source]);
  await git(root, ['check-ref-format', destination]);
  const original = await trackingState(checkout, destination);
  const verify = async () => {
    const [current, state] = await Promise.all([
      inspectCheckout(checkout.entry),
      trackingState(checkout, destination),
    ]);
    if (
      JSON.stringify(checkout) !== JSON.stringify(current) ||
      JSON.stringify(original) !== JSON.stringify(state)
    )
      throw new LocalCopyError('checkoutChanged');
  };
  const temp = await mkdtemp(path.join(tmpdir(), 'githome-fetch-'));
  try {
    const signal = AbortSignal.timeout(180000);
    await runGit(['init', '--bare', '--template=', temp], { signal });
    await writeFile(path.join(temp, 'objects/info/alternates'), original.objects + '\n');
    await runGit(['-C', temp, 'update-ref', 'refs/heads/base', checkout.head!], { signal });
    await runGit(
      [
        '-C',
        temp,
        'fetch',
        '--no-tags',
        '--no-recurse-submodules',
        '--',
        url,
        source + ':refs/heads/incoming',
      ],
      {
        credentials: { username: 'oauth2', token: request.token },
        signal,
      },
    );
    const incoming = await runGit(['-C', temp, 'rev-parse', '--verify', 'refs/heads/incoming^{commit}'], { signal });
    await verify();
    // Transfer objects without writing any ref. A concurrent external fetch must
    // never be overwritten, even if it finishes during this second transfer.
    await git(
      root,
      [
        'fetch',
        '--no-tags',
        '--no-prune',
        '--no-write-fetch-head',
        '--no-recurse-submodules',
        '--',
        temp,
        'refs/heads/incoming',
      ],
      {
        timeout: 120000,
        overrides: [...safeOptions, '-c', 'protocol.file.allow=always'],
      },
    );
    await verify();
    await git(
      root,
      ['update-ref', '--no-deref', '-m', 'GitHome fetch', destination, incoming, original.previous],
      { overrides: safeOptions },
    );
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
