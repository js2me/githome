import { describe, expect, it } from "vitest";
import type { AiTurnRequest } from "../../src/shared/lib/ai/types";
import { getDeveloperInstructions, getPrompt } from "./prompt";
import { readAiTurnRequest } from "./request";

const token = "fixture-secret-only-for-main";
const repositoryUrl = "https://git.example.test/team/project.git";
const turn: AiTurnRequest = {
  requestId: "turn-request", task: "discuss", systemPrompt: "Be brief",
  language: "en", question: "Remove the unused setting", context: "{}",
  workspace: {
    cacheScope: '["lab","first"]', repositoryUrl,
    revision: "a".repeat(40), credentials: { username: "oauth2", token },
    push: { repositoryUrl, branch: "feature" },
  },
};

describe("Codex local Git access from GitHome", () => {
  it("keeps an ordinary checkout read-only and does not expose credentials", () => {
    const parsed = readAiTurnRequest(turn);
    const instructions = getDeveloperInstructions(parsed);
    expect(instructions).toContain("read-only");
    expect(instructions).not.toContain("commit_review_changes");
    expect(instructions + getPrompt(parsed)).not.toContain(token);
  });

  it.each(["search", "discuss"] as const)(
    "allows a %s turn to set up required dependencies locally without changing tracked files",
    (task) => {
      const instructions = getDeveloperInstructions(readAiTurnRequest({ ...turn, task }));
      expect(instructions).toContain("install them yourself in the current Git worktree");
      expect(instructions).toContain("pnpm install --frozen-lockfile");
      expect(instructions).toContain("Skip installation when the checked-out code is enough");
      expect(instructions).toContain("Do not modify tracked files, commit, or push");
    },
  );

  it("directs verified code edits to local Git and keeps inline comments explicit", () => {
    const parsed = readAiTurnRequest({ ...turn, canEdit: true, canPublishComment: true });
    const instructions = getDeveloperInstructions(parsed);
    expect(instructions).toContain("current local Git worktree");
    expect(instructions).toContain("commit_review_changes");
    expect(instructions).toContain("Do not use a provider API");
    expect(instructions).toContain("use publish_review_comment");
    expect(instructions).toContain("Reading existing discussions is not a prerequisite");
    expect(instructions + getPrompt(parsed)).not.toContain(token);
  });

  it("rejects writable search turns, a missing push target, or resuming with host tools", () => {
    const editable = { ...turn, canEdit: true };
    expect(() => readAiTurnRequest({ ...editable, task: "search" })).toThrow("Invalid Codex turn");
    expect(() => readAiTurnRequest({ ...editable, threadId: "old-thread" })).toThrow("Invalid Codex turn");
    expect(() => readAiTurnRequest({ ...editable, workspace: { ...turn.workspace, push: undefined } }))
      .toThrow("Invalid Codex turn");
  });

  it("directs CI questions to the diagnostics tool without granting writes", () => {
    const parsed = readAiTurnRequest({ ...turn, canReadPipeline: true });
    const instructions = getDeveloperInstructions(parsed);
    expect(instructions).toContain("read_review_pipeline");
    expect(instructions).toContain("read-only");
    expect(instructions).not.toContain(token);
    expect(() => readAiTurnRequest({ ...parsed, threadId: "old-thread" })).toThrow("Invalid Codex turn");
  });

  it("offers direct local tools without forcing review reads, scoped Git, or read-only mode", () => {
    const parsed = readAiTurnRequest({ ...turn, fullAccess: true, canEdit: true });
    const instructions = getDeveloperInstructions(parsed);
    expect(instructions).toContain("use the configured shell, Git, and provider tools");
    expect(instructions).toContain("You can also use Git directly");
    expect(instructions).not.toContain("Fetch the current discussion threads");
    expect(getPrompt(parsed)).toContain('"branch":"feature"');
    expect(instructions + getPrompt(parsed)).not.toContain(token);
    const closed = readAiTurnRequest({ ...turn, fullAccess: true, workspace: { ...turn.workspace, push: undefined } });
    expect(getDeveloperInstructions(closed)).not.toContain("read-only");
    expect(() => readAiTurnRequest({ ...parsed, task: "search" })).toThrow("Invalid Codex turn");
    expect(() => readAiTurnRequest({ ...parsed, fullAccess: false })).toThrow("Invalid Codex turn");
  });
});
