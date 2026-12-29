import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { LocalCloneRequest } from '../../../src/shared/lib/local-copies/clone';
import type { LocalCheckout } from '../../../src/shared/lib/local-copies/types';
import { parseLocalRemote } from '../../../src/shared/lib/local-copies/remote';
import { runGit } from '../../ai/workspace/git';
import { resolveClone } from '../clone/clone';
import { git, line, LocalCopyError } from '../git';
import { safeOptions } from './status';

export function fetchTarget(checkout: LocalCheckout, request: LocalCloneRequest) {
  const { tracking, entry } = checkout;
  const { url } = resolveClone(request);
  const target = parseLocalRemote('', url);
  const matches = checkout.remotes.filter((remote) => remote.name === tracking?.remote);
  const remote = matches[0];
  if (
    !tracking ||
    !target ||
    !checkout.head ||
    request.connectionId !== entry.connectionId ||
    request.projectId !== entry.projectId ||
    matches.length !== 1 ||
    remote.path !== target.path ||
    (remote.transport === 'web' ? remote.origin !== target.origin : remote.host !== target.host) ||
    !/^[\w.-]+$/.test(tracking.remote)
  )
    throw new LocalCopyError('checkoutChanged');
  return {
    url,
    source: 'refs/heads/' + tracking.branch,
    destination: 'refs/remotes/' + tracking.remote + '/' + tracking.branch,
  };
}

// Keep credentials away from the checkout's config, helpers, hooks and URL rewrites.
export async function fetchTracking(checkout: LocalCheckout, request: LocalCloneRequest) {
  const { url, source, destination } = fetchTarget(checkout, request);
  const root = checkout.entry.path;
  await git(root, ['check-ref-format', source]);
  await git(root, ['check-ref-format', destination]);
  const upstream = line(
    await git(root, ['for-each-ref', '--format=%(upstream)', 'refs/heads/' + checkout.branch]),
  );
  if (
    upstream !== destination ||
    (await git(root, ['symbolic-ref', '-q', destination], { allowMissing: true }))
  )
    throw new LocalCopyError('checkoutChanged');
  const objects = line(
    await git(root, ['rev-parse', '--path-format=absolute', '--git-path', 'objects']),
  );
  if (/[\r\n]/.test(objects)) throw new LocalCopyError('gitFailed');
  const temp = await mkdtemp(path.join(tmpdir(), 'githome-fetch-'));
  try {
    const signal = AbortSignal.timeout(180000);
    await runGit(['init', '--bare', '--template=', temp], { signal });
    await writeFile(path.join(temp, 'objects/info/alternates'), objects + '\n');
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
        '+refs/heads/incoming:' + destination,
      ],
      {
        timeout: 120000,
        overrides: [...safeOptions, '-c', 'protocol.file.allow=always'],
      },
    );
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
