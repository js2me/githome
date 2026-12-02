import { execFileSync } from "node:child_process";
import { mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanupExpiredWorktrees } from "../../workspace/cleanup";
import { runGit } from "../../workspace/git";
import { ReviewWorkspaceCache } from "../../workspace/workspace";
import { createReviewCommitter } from "./commit-review-changes";

vi.mock("../../workspace/git", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../workspace/git")>();
  return { ...actual, runGit: vi.fn(actual.runGit) };
});

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
const realGit = (await vi.importActual<typeof import("../../workspace/git")>("../../workspace/git")).runGit;
const baseUrl = "https://forge.example/team/project.git";
const forkUrl = "https://forge.example/fork/project.git";
const branch = "feature";
const ref = `refs/heads/${branch}`;

describe("commit_review_changes", () => {
  let root: string;
  let source: string;
  let remote: string;
  let cacheDirectory: string;
  let checkout: string;
  let revision: string;
  let cache: ReviewWorkspaceCache;
  let checkoutRequest: Parameters<ReviewWorkspaceCache["prepare"]>[0];
  const publish = (input: unknown) =>
    createReviewCommitter(checkout, checkoutRequest)!(input, new AbortController().signal);

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "githome-git-write-"));
    source = join(root, "source");
    remote = join(root, "fork.git");
    cacheDirectory = join(root, "cache");
    git("init", "-q", "--template=", "-b", branch, source);
    git("-C", source, "config", "user.name", "GitHome Test");
    git("-C", source, "config", "user.email", "test@example.test");
    await writeFile(join(source, "large.conf"), "seed\n");
    git("-C", source, "add", "large.conf");
    git("-C", source, "-c", "commit.gpgsign=false", "commit", "-qm", "Seed");
    revision = git("-C", source, "rev-parse", "HEAD");
    git("clone", "-q", "--bare", source, remote);

    vi.mocked(runGit).mockReset().mockImplementation((args, options) => {
      if (args.includes("fetch") || args.includes("push")) {
        expect(args).toContain(args.includes("fetch") ? baseUrl : forkUrl);
        return realGit(["-c", "protocol.file.allow=always", ...args.map((arg) =>
          arg === baseUrl ? source : arg === forkUrl ? remote : arg)], options);
      }
      return realGit(args, options);
    });
    cache = new ReviewWorkspaceCache(cacheDirectory);
    checkoutRequest = {
      repositoryUrl: baseUrl, revision, push: { repositoryUrl: forkUrl, branch },
    };
    // Seed the existing snapshot cache and reuse its Git objects for editing.
    await cache.prepare({ repositoryUrl: baseUrl, revision });
    checkout = await cache.prepare(checkoutRequest);
    git("-C", checkout, "config", "user.name", "GitHome Test");
    git("-C", checkout, "config", "user.email", "test@example.test");
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("reuses cached objects and pushes a file larger than 64 KiB to the fork, not the target", async () => {
    expect(vi.mocked(runGit).mock.calls.filter(([args]) => args.includes("fetch"))).toHaveLength(1);
    const contents = "large setting\n".repeat(7000);
    await writeFile(join(checkout, "large.conf"), contents);
    await writeFile(join(checkout, "unrelated.txt"), "leave me local");
    const result = await publish({ message: "Update large config", paths: ["large.conf"] });

    expect(result.success).toBe(true);
    const head = git("-C", remote, "rev-parse", ref);
    expect(result.message).toContain(head);
    expect(git("-C", remote, "show", `${ref}:large.conf`)).toBe(contents.trim());
    expect(git("-C", remote, "ls-tree", "--name-only", ref)).toBe("large.conf");
    expect(git("-C", source, "rev-parse", ref)).toBe(revision);
    expect(await cache.prepare(checkoutRequest)).toBe(checkout);
    expect(await cache.prepare({ repositoryUrl: baseUrl, revision })).not.toBe(checkout);
  });

  it("preserves a local commit when the remote branch was deleted", async () => {
    await writeFile(join(checkout, "large.conf"), "Local change\n");
    const local = await publish({ message: "Local change", paths: ["large.conf"], push: false });
    expect(local.success).toBe(true);
    git("-C", remote, "update-ref", "-d", ref);
    const rejected = await publish({ paths: [] });
    expect(rejected).toMatchObject({ success: false, message: expect.stringContaining("saved locally") });
    expect(git("-C", remote, "for-each-ref", "--format=%(refname)", ref)).toBe("");
    expect(await cache.prepare(checkoutRequest)).toBe(checkout);
    expect(git("-C", checkout, "show", "HEAD:large.conf")).toBe("Local change");

    const old = new Date("2020-01-01");
    await utimes(checkout, old, old);
    expect(await cleanupExpiredWorktrees({ cacheDirectory, expiresBefore: Date.now() - 5_000, protectedWorktrees: [] }))
      .toMatchObject({ removed: 0 });
  });

  it("leaves a dirty checkout alone and cleans up a successfully pushed clean checkout", async () => {
    const clean = () => cleanupExpiredWorktrees({ cacheDirectory, expiresBefore: Date.now() - 5_000, protectedWorktrees: [] });
    const old = new Date("2020-01-01");
    await writeFile(join(checkout, "large.conf"), "Edited\n");
    await utimes(checkout, old, old);
    expect(await clean()).toMatchObject({ removed: 0 });
    expect((await publish({ message: "Edit config", paths: ["large.conf"] })).success).toBe(true);
    await utimes(checkout, old, old);
    expect(await clean()).toMatchObject({ removed: 1 });
  });

  it("rejects traversal, mismatched Git hosts and concurrent writers", async () => {
    expect((await publish({ message: "Invalid", paths: ["../outside"] })).success).toBe(false);
    const invalid = { ...checkoutRequest, push: { repositoryUrl: "https://other.example/fork/project.git", branch } };
    await expect(cache.prepare(invalid)).rejects.toThrow("same Git server");
    await cache.useCheckout(checkoutRequest, undefined, async () => {
      await expect(cache.prepare(checkoutRequest)).rejects.toThrow("current Codex turn");
    });
  });
});
