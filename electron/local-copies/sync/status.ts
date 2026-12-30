import { devNull } from 'node:os';
import { access } from 'node:fs/promises';
import path from 'node:path';
import type { GitSnapshot } from '../../../src/shared/lib/local-copies/sync';
import type { LocalCopyEntry } from '../../../src/shared/lib/local-copies/types';
import { inspectCheckout } from '../checkout';
import { filterOverrides, git, line, LocalCopyError } from '../git';

export const safeOptions = [
  '-c',
  'core.hooksPath=' + devNull,
  '-c',
  'gc.auto=0',
  '-c',
  'maintenance.auto=false',
];
const format = '--format=%h %cs %s';

export async function upstreamSha(root: string) {
  return line(
    await git(
      root,
      ['rev-parse', '--verify', '--quiet', '--end-of-options', '@{upstream}^{commit}'],
      { allowMissing: true },
    ).catch(() => ''),
  );
}

export async function snapshot(entry: LocalCopyEntry): Promise<GitSnapshot> {
  const checkout = await inspectCheckout(entry);
  const { head, branch } = checkout;
  const root = entry.path;
  const overrides = [...safeOptions, ...(await filterOverrides(root))];
  const [changes, refs, merged, latest, gitDir] = await Promise.all([
    git(
      root,
      ['status', '--porcelain=v1', '--untracked-files=normal', '--ignore-submodules=none'],
      { overrides },
    ),
    git(root, [
      'for-each-ref',
      // Do not include paths from other worktrees in the renderer or the
      // newline-delimited output. Only the occupied flag is needed.
      '--format=%(refname:strip=2)%00%(objectname)%00%(if)%(worktreepath)%(symref)%(then)1%(end)%00%(committerdate:short) %(subject)',
      'refs/heads/',
    ]),
    head
      ? git(root, ['for-each-ref', '--merged=HEAD', '--format=%(refname:strip=2)', 'refs/heads/'])
      : '',
    head ? git(root, ['log', '-1', format, head]) : '',
    git(root, ['rev-parse', '--absolute-git-dir']),
  ]);
  const inProgress = await Promise.all(
    [
      'MERGE_HEAD',
      'REVERT_HEAD',
      'CHERRY_PICK_HEAD',
      'rebase-merge',
      'rebase-apply',
      'BISECT_START',
      'sequencer',
    ].map((name) =>
      access(path.join(line(gitDir), name)).then(
        () => true,
        (error) => error.code !== 'ENOENT',
      ),
    ),
  );
  const mergedNames = new Set(merged.split('\n'));
  const branches = refs
    .split('\n')
    .filter(Boolean)
    .map((record) => {
      const [name, sha, occupied, latest] = record.split('\0');
      return {
        name, sha, latest, merged: name !== branch && mergedNames.has(name),
        ...(name !== branch && occupied && { inUse: true }),
      };
    });
  let upstream: GitSnapshot['upstream'] = null;
  if (head && branch && checkout.tracking) {
    const sha = await upstreamSha(root);
    if (sha) {
      const [ahead, behind] = (
        await git(root, ['rev-list', '--count', '--left-right', head + '...' + sha])
      )
        .trim()
        .split(/\s+/)
        .map(Number);
      const incoming = behind
        ? line(await git(root, ['log', '-5', format, head + '..' + sha])).split('\n')
        : [];
      upstream = { sha, ahead, behind, incoming };
    }
  }
  if (JSON.stringify(checkout) !== JSON.stringify(await inspectCheckout(entry)))
    throw new LocalCopyError('checkoutChanged');
  return {
    checkout,
    dirty: !!changes || inProgress.some(Boolean),
    branches,
    latest: line(latest),
    upstream,
  };
}
