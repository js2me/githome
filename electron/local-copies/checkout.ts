import { realpath } from 'node:fs/promises';
import path from 'node:path';
import { parseLocalRemote } from '../../src/shared/lib/local-copies/remote';
import type { LocalCheckout, LocalCopyEntry } from '../../src/shared/lib/local-copies/types';
import { fields, git, line, LocalCopyError } from './git';

export async function checkoutRoot(directory: string) {
  const canonical = await realpath(directory).catch(() => {
    throw new LocalCopyError('folderUnavailable');
  });
  try {
    const root = line(await git(canonical, ['rev-parse', '--show-toplevel']));
    const resolved = await realpath(root);
    const relative = path.relative(resolved, canonical);
    if (path.isAbsolute(relative) || relative === '..' || relative.startsWith(`..${path.sep}`))
      throw new LocalCopyError('notRepository');
    return resolved;
  } catch (error) {
    if (
      error instanceof LocalCopyError &&
      (error.code === 'gitMissing' || error.code === 'folderUnavailable')
    ) throw error;
    throw new LocalCopyError('notRepository');
  }
}

export async function inspectCheckout(entry: LocalCopyEntry): Promise<LocalCheckout> {
  if ((await checkoutRoot(entry.path)) !== entry.path) throw new LocalCopyError('notRepository');
  const [branchOutput, headOutput, remoteOutput] = await Promise.all([
    git(entry.path, ['symbolic-ref', '--quiet', 'HEAD'], { allowMissing: true }),
    git(entry.path, ['rev-parse', '--verify', '--quiet', 'HEAD'], { allowMissing: true }),
    git(entry.path, ['config', '--null', '--get-regexp', '^remote\\..*\\.url$'], {
      allowMissing: true,
    }),
  ]);
  const branch = line(branchOutput).replace(/^refs\/heads\//, '') || null;
  const remotes = fields(remoteOutput).flatMap((item) => {
    const separator = item.indexOf('\n');
    const name = item.slice('remote.'.length, separator - '.url'.length);
    const remote = parseLocalRemote(name, item.slice(separator + 1));
    return remote ? [remote] : [];
  });
  let tracking: LocalCheckout['tracking'] = null;
  if (branch) {
    const [remote, upstream] = await Promise.all([
      git(entry.path, ['config', '--get', `branch.${branch}.remote`], { allowMissing: true }),
      git(entry.path, ['config', '--get', `branch.${branch}.merge`], { allowMissing: true }),
    ]);
    const ref = line(upstream);
    if (remote && line(remote) !== '.' && ref.startsWith('refs/heads/'))
      tracking = { remote: line(remote), branch: ref.slice('refs/heads/'.length) };
  }
  return { entry, branch, head: line(headOutput) || null, remotes, tracking };
}
