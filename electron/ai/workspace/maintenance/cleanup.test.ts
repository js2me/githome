import { execFileSync } from "node:child_process";
import { lstat, mkdir, mkdtemp, readFile, rm, symlink, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanupExpiredWorktrees } from "../cleanup";
import { isWorkspaceCleanupRequest } from "./protocol";

const old = new Date("2025-03-01T12:00:00.000Z");
const fresh = new Date("2025-03-10T12:00:00.000Z");
const expiresBefore = new Date("2025-03-06T12:00:00.000Z").getTime();
const exists = (path: string) => lstat(path).then(() => true, () => false);
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();

describe("background worktree cleanup", () => {
  let temp: string;
  let cacheDirectory: string;

  beforeEach(async () => {
    temp = await mkdtemp(join(tmpdir(), "githome-worktree-cleanup-"));
    cacheDirectory = join(temp, "cache");
    await mkdir(cacheDirectory);
  });

  afterEach(async () => {
    await rm(temp, { recursive: true, force: true });
  });

  const repositoryRoot = (key: string) => join(cacheDirectory, key.repeat(64));
  const checkoutPath = (key: string, revision: string) => join(repositoryRoot(key), "worktrees", revision);
  const createCheckout = async (key: string, revision: string, time: Date) => {
    const checkout = checkoutPath(key, revision);
    await mkdir(checkout, { recursive: true });
    await writeFile(join(checkout, "tracked.txt"), "workspace content");
    await utimes(checkout, time, time);
    return checkout;
  };
  const cleanup = (protectedWorktrees: string[] = []) =>
    cleanupExpiredWorktrees({ cacheDirectory, expiresBefore, protectedWorktrees });

  it("keeps recent, unrecognized, and protected repo roots, including inactive sibling checkouts", async () => {
    const staleCheckout = await createCheckout("a", "a".repeat(40), old);
    const freshCheckout = await createCheckout("a", "b".repeat(40), fresh);
    const unmanaged = await createCheckout("a", "notes", old);
    const protectedCheckout = await createCheckout("b", "a".repeat(40), old);
    const protectedSibling = await createCheckout("b", "b".repeat(40), old);

    expect(await cleanup([protectedCheckout])).toEqual({ removed: 1, failed: 0, hasMore: false });
    expect(await exists(staleCheckout)).toBe(false);
    for (const checkout of [freshCheckout, unmanaged, protectedCheckout, protectedSibling]) {
      expect(await readFile(join(checkout, "tracked.txt"), "utf8")).toBe("workspace content");
    }
  });

  it("removes registered worktrees without removing stored git objects", async () => {
    const repository = join(repositoryRoot("a"), "objects.git");
    await mkdir(repositoryRoot("a"));
    git("init", "--bare", "--quiet", "--template=", repository);
    const source = join(temp, "seed");
    git("init", "--quiet", "--template=", "-b", "main", source);
    await writeFile(join(source, "example.ts"), "export const smoke = true;\n");
    git("-C", source, "add", "example.ts");
    git("-C", source, "-c", "user.name=Test", "-c", "user.email=test@example.test", "-c", "commit.gpgsign=false", "commit", "--quiet", "-m", "Seed");
    const revision = git("-C", source, "rev-parse", "HEAD");
    const checkout = checkoutPath("a", revision);
    git(`--git-dir=${repository}`, "fetch", "--quiet", source, revision);
    git(`--git-dir=${repository}`, "worktree", "add", "--quiet", "--detach", checkout, revision);
    await utimes(checkout, old, old);

    expect(await cleanup()).toEqual({ removed: 1, failed: 0, hasMore: false });
    expect(await exists(checkout)).toBe(false);
    expect(git(`--git-dir=${repository}`, "cat-file", "-t", revision)).toBe("commit");
    expect(git(`--git-dir=${repository}`, "worktree", "list", "--porcelain")).not.toContain(revision);
  });

  it("does not follow symlinks below or in place of the cache directory", async () => {
    const foreign = join(temp, "foreign");
    const foreignWorktrees = join(foreign, "worktrees");
    const foreignCheckout = join(foreignWorktrees, "a".repeat(40));
    await mkdir(foreignCheckout, { recursive: true });
    await writeFile(join(foreignCheckout, "keep.txt"), "unrelated");
    await utimes(foreignCheckout, old, old);

    await symlink(foreign, repositoryRoot("a"), "junction");
    await mkdir(repositoryRoot("b"));
    await symlink(foreignWorktrees, join(repositoryRoot("b"), "worktrees"), "junction");
    await mkdir(join(repositoryRoot("c"), "worktrees"), { recursive: true });
    await symlink(foreignCheckout, checkoutPath("c", "d".repeat(40)), "junction");
    const isolated = await createCheckout("d", "f".repeat(40), old);
    await symlink(foreign, join(repositoryRoot("d"), "objects.git"), "junction");
    const cacheLink = join(temp, "cache-link");
    await symlink(cacheDirectory, cacheLink, "junction");

    expect(await cleanup()).toEqual({ removed: 0, failed: 0, hasMore: false });
    expect(await cleanupExpiredWorktrees({ cacheDirectory: cacheLink, expiresBefore, protectedWorktrees: [] }))
      .toEqual({ removed: 0, failed: 0, hasMore: false });
    expect(await readFile(join(foreignCheckout, "keep.txt"), "utf8")).toBe("unrelated");
    expect(await exists(isolated)).toBe(true);
  });

  it("limits a batch and reports more eligible work without counting protected roots", async () => {
    const protectedCheckout = await createCheckout("f", "a".repeat(40), old);
    for (let n = 1; n <= 17; ++n) {
      await createCheckout("a", n.toString(16).padStart(40, "0"), old);
    }

    expect(await cleanup([protectedCheckout])).toEqual({ removed: 16, failed: 0, hasMore: true });
    expect(await cleanup([protectedCheckout])).toEqual({ removed: 1, failed: 0, hasMore: false });
    expect(await exists(protectedCheckout)).toBe(true);
  });

  it("rejects relative or malformed paths and invalid cutoffs", () => {
    expect(isWorkspaceCleanupRequest({ cacheDirectory, expiresBefore, protectedWorktrees: [] })).toBe(true);
    expect(isWorkspaceCleanupRequest({ cacheDirectory: "..", expiresBefore, protectedWorktrees: [] })).toBe(false);
    expect(isWorkspaceCleanupRequest({ cacheDirectory, expiresBefore: Number.POSITIVE_INFINITY, protectedWorktrees: [] })).toBe(false);
    expect(isWorkspaceCleanupRequest({ cacheDirectory, expiresBefore, protectedWorktrees: ["relative"] })).toBe(false);
  });
});
