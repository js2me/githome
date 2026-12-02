import { describe, expect, it } from "vitest";
import type { AiForgeAccess, AiTurnRequest } from "../../src/shared/lib/ai/types";
import { getDeveloperInstructions, getPrompt } from "./prompt";
import { readAiTurnRequest } from "./request";

const token = "fixture-secret-only-for-main";
const forge: AiForgeAccess = {
  connection: {
    id: "lab", provider: "gitlab", gitlabUrl: "https://git.example.test",
    credentialsRevision: "first", gitToken: token,
  },
  repository: "team/project", projectId: 42, reviewNumber: 17, mode: "read",
};
const turn: AiTurnRequest = {
  requestId: "turn-request", task: "discuss", systemPrompt: "Be brief",
  language: "en", question: "Are the checks green?", context: "{}", forge,
  workspace: {
    cacheScope: '["lab","first"]',
    repositoryUrl: "https://git.example.test/team/project.git",
    revision: "a".repeat(40), credentials: { username: "oauth2", token },
  },
};

describe("Codex provider access from GitHome", () => {
  it("passes repository and review hints without passing provider credentials into the prompt", () => {
    const parsed = readAiTurnRequest(turn);
    const instructions = getDeveloperInstructions(parsed);
    expect(instructions).toContain("forge_request");
    expect(instructions).toContain("/api/v4/projects/42");
    expect(instructions).toContain("current review number is 17");
    expect(instructions).toContain("read-only");
    expect(instructions + getPrompt(parsed)).not.toContain(token);
  });

  it("exposes both write tools on an ordinary turn without treating the question as an action", () => {
    const write = { ...turn, forge: { ...forge, mode: "write" as const } };
    const inline = readAiTurnRequest({ ...write, canPublishComment: true });
    const instructions = getDeveloperInstructions(inline);
    expect(instructions).toContain("Write only if the latest reviewer message explicitly requests that change");
    expect(instructions).toContain("use publish_review_comment for the selected diff");
    expect(instructions).not.toMatch(/\b(?:button|chose to enable)\b/i);
    expect(getPrompt(inline)).toContain("Are the checks green?");
    expect(() => readAiTurnRequest({ ...turn, canPublishComment: true })).toThrow("read-only");
  });

  it("rejects a tool capability from another connection or a resumed native thread", () => {
    expect(() => readAiTurnRequest({ ...turn, threadId: "old-thread" })).toThrow("Invalid Codex turn");
    expect(() => readAiTurnRequest({ ...turn, forge: { ...forge, connection: { ...forge.connection, id: "other" } } }))
      .toThrow("does not match");
    expect(() => readAiTurnRequest({ ...turn, forge: { ...forge, connection: { ...forge.connection, gitToken: "other" } } }))
      .toThrow("does not match");
  });
});
