import { lstat, readdir, rm, utimes } from 'node:fs/promises';
import { join } from 'node:path';
import { GitError, runGit } from './git';

const retentionMs = 7 * 24 * 60 * 60 * 1000;
const cleanupLimit = 16;

export const touchCheckout = async (checkout: string) => {
  const now = new Date();
  await utimes(checkout, now, now).catch(() => undefined);
};

export async function removeCheckout(repository: string, checkout: string, signal?: AbortSignal) {
  try {
    await runGit([`--git-dir=${repository}`, 'worktree', 'remove', '--force', '--', checkout], { signal });
  } catch (error) {
    if (!(error instanceof GitError) || error.kind !== 'failed') throw error;
    await rm(checkout, { recursive: true, force: true });
  }
}

export async function pruneExpiredCheckouts(cacheDirectory: string) {
  const expiresBefore = Date.now() - retentionMs;
  const roots = await readdir(cacheDirectory, { withFileTypes: true }).catch(() => []);
  let attempts = 0;
  for (const root of roots) {
    if (!root.isDirectory() || !/^[a-f0-9]{64}$/.test(root.name)) continue;
    const worktrees = join(cacheDirectory, root.name, 'worktrees');
    const repository = join(cacheDirectory, root.name, 'objects.git');
    const entries = await readdir(worktrees, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (!entry.isDirectory() || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(entry.name)) continue;
      const checkout = join(worktrees, entry.name);
      const info = await lstat(checkout).catch(() => undefined);
      if (!info?.isDirectory() || info.mtimeMs >= expiresBefore) continue;
      await removeCheckout(repository, checkout).catch(() => undefined);
      if (++attempts >= cleanupLimit) return;
    }
  }
}
