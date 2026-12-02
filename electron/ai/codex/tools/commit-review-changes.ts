import { join } from "node:path";
import { markPushed } from "../../workspace/edit-state";
import { GitError, runGit } from "../../workspace/git";
import type { ReviewWorkspaceRequest } from "../../workspace/workspace";

export type ReviewCommitter = (
  input: unknown,
  signal: AbortSignal,
) => Promise<{ success: boolean; message: string }>;

export const commitReviewChangesTool = {
  type: "function",
  name: "commit_review_changes",
  description: "Commit selected local worktree changes and push to the current review source branch. Use empty paths only to push an existing local commit.",
  inputSchema: {
    type: "object",
    properties: {
      message: { type: "string", description: "Git commit message." },
      paths: {
        type: "array",
        items: { type: "string" },
        description: "Explicit repository-relative file paths to stage, including deletions.",
      },
      push: { type: "boolean", description: "False to commit locally without pushing. Defaults to true." },
    },
    required: ["paths"],
    additionalProperties: false,
  },
} as const;

const isPath = (path: unknown): path is string =>
  typeof path === "string" && path.length <= 4096 && !/[\\:\0\r\n]/.test(path) &&
  path.split("/").every((part) => part && part !== "." && part !== ".." && part.toLowerCase() !== ".git");

function readInput(input: unknown) {
  const value = input as { message?: unknown; paths?: unknown; push?: unknown } | null;
  if (!value || !Array.isArray(value.paths) || value.paths.length > 1000 ||
    !value.paths.every(isPath) || (value.push !== undefined && typeof value.push !== "boolean") ||
    (value.paths.length && (typeof value.message !== "string" || !value.message.trim() ||
      value.message.length > 4000 || value.message.includes("\0")))) return;
  return {
    paths: [...new Set<string>(value.paths)],
    message: typeof value.message === "string" ? value.message.trim() : "",
    push: value.push !== false,
  };
}

const outcome = (success: boolean, message: string) => ({ success, message });

export function createReviewCommitter(
  cwd: string,
  { revision, push, credentials }: ReviewWorkspaceRequest,
  onPushed?: () => void,
): ReviewCommitter | undefined {
  if (!push) return;
  const ref = `refs/heads/${push.branch}`;
  const expected = revision.toLowerCase();

  return async (raw, signal) => {
    const input = readInput(raw);
    if (!input) return outcome(false, "Provide valid repository-relative paths and a commit message.");
    const git = (args: string[]) => runGit(["-C", cwd, ...args], { signal });
    const head = () => git(["rev-parse", "--verify", "HEAD"]);
    await git(["check-ref-format", ref]);
    await git(["merge-base", "--is-ancestor", expected, "HEAD"]);

    if (input.paths.length) {
      if (await git(["diff", "--cached", "--name-only"])) {
        return outcome(false, "The worktree already has staged changes. Nothing was committed or pushed.");
      }
      const config = (key: string) =>
        runGit(["-C", cwd, "config", "--get", key], { signal, readUserConfig: true });
      let name: string;
      let email: string;
      try {
        [name, email] = await Promise.all([config("user.name"), config("user.email")]);
      } catch {
        return outcome(false, "Configure Git user.name and user.email locally before committing. The edits remain in the worktree.");
      }
      if (!name || !email) return outcome(false, "Git user.name and user.email are required to commit.");

      try {
        await git(["--literal-pathspecs", "add", "-A", "--", ...input.paths]);
        if (!(await git(["diff", "--cached", "--name-only"]))) {
          return outcome(false, "The selected paths have no changes to commit.");
        }
        const gitDir = await git(["rev-parse", "--absolute-git-dir"]);
        await git([
          "-c", `core.hooksPath=${join(gitDir, "githome-no-hooks")}`,
          "-c", `user.name=${name}`, "-c", `user.email=${email}`, "-c", "commit.gpgsign=false",
          "commit", "-m", input.message,
        ]);
      } catch {
        // Restore the previously clean index, without reverting any working files.
        await runGit(["-C", cwd, "--literal-pathspecs", "reset", "--quiet", "HEAD", "--", ...input.paths])
          .catch(() => undefined);
        return outcome(false, "Git could not create the commit. The edits remain in the worktree.");
      }
    }

    const commit = await head();
    if (commit === expected) return outcome(false, "There is no local commit to push.");
    await git(["merge-base", "--is-ancestor", expected, commit]);
    if (!input.push) return outcome(true, `Committed locally as ${commit}. Nothing was pushed.`);

    try {
      // The ancestry check guarantees a fast-forward. The explicit lease also
      // makes Git refuse a changed/deleted source branch atomically.
      await runGit([
        "-C", cwd, "push", "--no-verify", "--no-follow-tags", "--recurse-submodules=no",
        `--force-with-lease=${ref}:${expected}`, "--", push.repositoryUrl, `${commit}:${ref}`,
      ], { credentials, signal });
    } catch (error) {
      if (!(error instanceof GitError)) throw error;
      return outcome(false, `Commit ${commit} is saved locally. Git did not confirm the push to ${ref}. Check branch freshness and Git write access before retrying.`);
    }
    await markPushed(cwd, commit, signal).catch(() => undefined);
    onPushed?.();
    return outcome(true, `Pushed commit ${commit} to ${ref}.`);
  };
}
