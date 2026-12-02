import { lstat, readdir, rm, utimes } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import { editableCheckoutName, readPushed } from "./edit-state";
import { GitError, runGit } from "./git";
import type { WorkspaceCleanupRequest, WorkspaceCleanupResult } from "./maintenance/protocol";

const repositoryKey = /^[a-f0-9]{64}$/;
const revisionId = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const cleanupLimit = 16;
const gitRemovalTimeoutMs = 10_000;

export const touchCheckout = async (checkout: string) => {
  const now = new Date();
  await utimes(checkout, now, now).catch(() => undefined);
};

export async function removeCheckout(repository: string, checkout: string, signal?: AbortSignal) {
  try {
    await runGit([`--git-dir=${repository}`, "worktree", "remove", "--force", "--", checkout], { signal });
  } catch (error) {
    if (!(error instanceof GitError)) throw error;
    await rm(checkout, { recursive: true, force: true });
  }
}

function getProtectedRepositories(cacheDirectory: string, worktrees: readonly string[]) {
  const names = new Set<string>();
  for (const worktree of worktrees) {
    const [key, directory, revision, ...rest] = relative(cacheDirectory, resolve(worktree)).split(sep);
    if (repositoryKey.test(key) && directory === "worktrees" && (revisionId.test(revision) || editableCheckoutName.test(revision)) && !rest.length) {
      names.add(key);
    }
  }
  return names;
}

async function inspect(path: string) {
  try {
    return await lstat(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}

export async function cleanupExpiredWorktrees({
  cacheDirectory: inputDirectory,
  expiresBefore,
  protectedWorktrees,
}: WorkspaceCleanupRequest): Promise<WorkspaceCleanupResult> {
  const cacheDirectory = resolve(inputDirectory);
  const result: WorkspaceCleanupResult = { removed: 0, failed: 0, hasMore: false };

  // Reject symbolic links for the cache and every path component inside it.
  if (!(await inspect(cacheDirectory))?.isDirectory()) return result;

  const protectedRepositories = getProtectedRepositories(cacheDirectory, protectedWorktrees);
  const roots = await readdir(cacheDirectory, { withFileTypes: true });
  let attempts = 0;
  for (const root of roots) {
    if (!root.isDirectory() || !repositoryKey.test(root.name) || protectedRepositories.has(root.name)) continue;
    const rootPath = join(cacheDirectory, root.name);
    const worktrees = join(rootPath, "worktrees");
    const repository = join(rootPath, "objects.git");
    if (!(await inspect(rootPath))?.isDirectory() || !(await inspect(worktrees))?.isDirectory()) continue;
    const repositoryInfo = await inspect(repository);
    if (repositoryInfo && !repositoryInfo.isDirectory()) continue;

    const entries = await readdir(worktrees, { withFileTypes: true });
    for (const entry of entries) {
      const editable = editableCheckoutName.exec(entry.name);
      if (!entry.isDirectory() || (!editable && !revisionId.test(entry.name))) continue;
      const checkout = join(worktrees, entry.name);
      const info = await inspect(checkout);
      if (!info?.isDirectory() || info.mtimeMs >= expiresBefore) continue;
      if (editable) {
        if (!repositoryInfo || !await canRemoveEditable(checkout, editable[1])) continue;
      }
      if (attempts >= cleanupLimit) return { ...result, hasMore: true };
      attempts += 1;
      try {
        if (editable) {
          // Git rechecks for local changes. Never force-remove a writable checkout.
          await runGit([`--git-dir=${repository}`, "worktree", "remove", "--", checkout], {
            signal: AbortSignal.timeout(gitRemovalTimeoutMs),
          });
        } else if (repositoryInfo) {
          await removeCheckout(repository, checkout, AbortSignal.timeout(gitRemovalTimeoutMs));
        }
        else await rm(checkout, { recursive: true, force: true });
        result.removed += 1;
      } catch {
        result.failed += 1;
      }
    }
  }
  return result;
}

async function canRemoveEditable(checkout: string, revision: string) {
  const signal = AbortSignal.timeout(gitRemovalTimeoutMs);
  try {
    const git = (args: string[]) => runGit(["-C", checkout, ...args], { signal });
    if (await git(["status", "--porcelain", "--untracked-files=all", "--ignored=matching"])) return false;
    const head = await git(["rev-parse", "--verify", "HEAD"]);
    return head === revision || head === await readPushed(checkout, signal);
  } catch {
    return false;
  }
}
