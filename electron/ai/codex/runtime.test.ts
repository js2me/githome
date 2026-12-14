import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { realpath } from "node:fs/promises";
import { dirname, join } from "node:path";
import { PassThrough } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import { version } from "../../../package.json";
import { getDeveloperInstructions } from "../prompt";
import { CodexRuntime } from "./index";

vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:child_process")>()),
  spawn: vi.fn(),
}));

interface Request {
  id?: string | number;
  method?: string;
  params?: Record<string, unknown>;
  result?: unknown;
  error?: unknown;
}

class MockCodex extends EventEmitter {
  readonly stdout = new PassThrough();
  readonly stderr = new PassThrough();
  readonly stdin = new PassThrough();
  readonly kill = vi.fn();
  readonly requests: Request[] = [];
  mcpServers = { example: { enabled: true } };
  policy = { type: "dangerFullAccess", networkAccess: true };
  approvalPolicy?: string;
  openedCwd?: string;
  onTurn?: (request: Request) => void;
  threadCwd?: unknown;
  threadModel?: unknown;
  threadEffort?: unknown;
  modelConfig: Record<string, string> = {};
  modelPages: Record<string, unknown> = {};

  constructor() {
    super();
    this.stdin.on("data", (chunk: Buffer) => {
      const request = JSON.parse(chunk.toString()) as Request;
      this.requests.push(request);
      this.emit("clientMessage", request);
      this.handle(request);
    });
  }

  send(data: unknown): void {
    this.stdout.write(`${JSON.stringify(data)}\n`);
  }

  respond(id: Request["id"], result: unknown): void {
    this.send({ id, result });
  }

  event(method: string, params: unknown): void {
    this.send({ method, params });
  }

  clientResponse(id: string): Promise<Request> {
    const response = this.requests.find((request) => request.id === id);
    if (response) return Promise.resolve(response);
    return new Promise((resolve) => {
      const listen = (request: Request) => {
        if (request.id !== id) return;
        this.off("clientMessage", listen);
        resolve(request);
      };
      this.on("clientMessage", listen);
    });
  }

  private handle({ id, method, params }: Request): void {
    if (method === "initialize") this.respond(id, {});
    else if (method === "config/read")
      this.respond(id, { config: { mcp_servers: this.mcpServers, ...this.modelConfig } });
    else if (method === "model/list")
      this.respond(id, this.modelPages[String(params?.cursor ?? "")] ?? { data: [] });
    else if (method === "thread/read")
      this.respond(id, {
        thread: { cwd: this.threadCwd, model: this.threadModel, reasoningEffort: this.threadEffort },
      });
    else if (method === "thread/start" || method === "thread/resume") {
      this.threadCwd = params?.cwd;
      this.respond(id, {
        thread: { id: params?.threadId ?? "thread-1" },
        cwd: this.openedCwd ?? params?.cwd,
        approvalPolicy: this.approvalPolicy ?? params?.approvalPolicy ?? "on-request",
        sandbox: this.policy,
      });
    } else if (method === "turn/start") {
      if (params?.model) this.threadModel = params.model;
      if (params?.effort) this.threadEffort = params.effort;
      this.onTurn?.({ id, method, params });
    } else if (method === "turn/interrupt") {
      this.respond(id, {});
      this.event("turn/completed", {
        threadId: params?.threadId,
        turn: { id: params?.turnId, status: "interrupted" },
      });
    }
  }
}

const mockSpawn = vi.mocked(spawn);

const model = (slug: string, efforts: string[], extra: Record<string, unknown> = {}) => ({
  id: `preset-${slug}`,
  model: slug,
  displayName: slug.toUpperCase(),
  supportedReasoningEfforts: efforts.map((reasoningEffort) => ({ reasoningEffort })),
  defaultReasoningEffort: efforts.at(0),
  ...extra,
});

function complete(mock: MockCodex, request: Request, content: string, started = false) {
  const turnId = `turn-${request.id}`;
  const { threadId } = request.params ?? {};
  const item = { id: "reply-1", type: "agentMessage", text: content };
  // Notifications can arrive before the response has been consumed by the caller.
  mock.event("item/agentMessage/delta", {
    threadId: "another-thread",
    turnId,
    itemId: item.id,
    delta: "ignore",
  });
  mock.event("item/agentMessage/delta", {
    threadId,
    turnId,
    itemId: item.id,
    delta: content.slice(0, 4),
  });
  if (!started) mock.respond(request.id, { turn: { id: turnId } });
  mock.event("item/completed", { threadId, turnId, item });
  mock.event("turn/completed", {
    threadId,
    turn: { id: turnId, status: "completed", items: [item] },
  });
}

function requestComment(
  mock: MockCodex,
  request: Request,
  id: string,
  overrides: Record<string, unknown> = {},
) {
  mock.send({
    id,
    method: "item/tool/call",
    params: {
      threadId: request.params?.threadId,
      turnId: `turn-${request.id}`,
      callId: id,
      namespace: null,
      tool: "publish_review_comment",
      arguments: { body: "  Why expose this constant?  " },
      ...overrides,
    },
  });
}

function requestForge(
  mock: MockCodex,
  request: Request,
  id: string,
  args: unknown,
  overrides: Record<string, unknown> = {},
) {
  requestComment(mock, request, id, { tool: "forge_request", arguments: args, ...overrides });
}

function requestCommit(
  mock: MockCodex,
  request: Request,
  id: string,
  args: unknown,
  overrides: Record<string, unknown> = {},
) {
  requestComment(mock, request, id, { tool: "commit_review_changes", arguments: args, ...overrides });
}

describe("CodexRuntime", () => {
  let runtime: CodexRuntime;
  let mock: MockCodex;
  let options: {
    executable: string;
    cwd: string;
    prompt: string;
    onDelta: Mock<(delta: string) => void>;
    onThread: Mock<(id: string) => void>;
  };

  beforeEach(async () => {
    mock = new MockCodex();
    mockSpawn.mockReset().mockReturnValue(mock as unknown as ReturnType<typeof spawn>);
    runtime = new CodexRuntime();
    options = {
      executable: process.execPath,
      cwd: await realpath(process.cwd()),
      prompt: "Why did the behavior change?",
      onDelta: vi.fn<(delta: string) => void>(),
      onThread: vi.fn<(id: string) => void>(),
    };
  });

  afterEach(() => runtime.dispose());

  it("inherits local settings, streams a scoped conversation and resumes with the same process", async () => {
    mock.onTurn = (request) => {
      mock.send({ id: "permission", method: "item/commandExecution/requestApproval" });
      requestComment(mock, request, "unavailable");
      requestForge(mock, request, "forge-unavailable", { method: "GET", path: "/api/v4/projects" });
      complete(mock, request, "Because the boundary changed.");
    };

    const developerInstructions = getDeveloperInstructions({
      language: "ru",
      systemPrompt: "Answer more simply and concisely",
    });
    expect(developerInstructions).toContain("Answer more simply and concisely");
    expect(developerInstructions).toContain("Answer in Russian");
    const reply = await runtime.runTurn({ ...options, developerInstructions });
    expect(mockSpawn).toHaveBeenCalledWith(expect.any(String), ["app-server"], expect.any(Object));
    expect(reply).toEqual({
      threadId: "thread-1",
      text: "Because the boundary changed.",
    });
    expect(options.onThread).toHaveBeenCalledWith("thread-1");
    expect(options.onDelta.mock.calls.flat().join("")).toBe(reply.text);
    expect(mock.requests).toContainEqual({
      id: "permission",
      result: { decision: "decline" },
    });
    expect(mock.requests.find((r) => r.method === "initialize")?.params).toMatchObject({
      clientInfo: { name: "githome", version },
      capabilities: { experimentalApi: true },
    });
    await expect(mock.clientResponse("unavailable")).resolves.toMatchObject({
      result: { success: false },
    });
    await expect(mock.clientResponse("forge-unavailable")).resolves.toMatchObject({
      result: { success: false },
    });
    expect(mock.requests.find((r) => r.method === "thread/start")?.params).toEqual({
      cwd: options.cwd,
      developerInstructions,
    });
    expect(mock.requests.find((r) => r.method === "turn/start")?.params).toEqual({
      cwd: options.cwd,
      threadId: "thread-1",
      input: [{ type: "text", text: options.prompt, text_elements: [] }],
    });
    await runtime.runTurn({ ...options, threadId: reply.threadId, developerInstructions });
    expect(mockSpawn).toHaveBeenCalledTimes(1);
    expect(mock.requests.find((r) => r.method === "thread/resume")?.params).toMatchObject(
      {
        threadId: "thread-1",
        cwd: options.cwd,
        developerInstructions,
        excludeTurns: true,
      },
    );
  });

  it("requests full access without approvals only for direct chat, including resumed threads", async () => {
    mock.onTurn = (request) => complete(mock, request, "Done.");
    const reply = await runtime.runTurn({ ...options, fullAccess: true });
    await runtime.runTurn({ ...options, fullAccess: true, threadId: reply.threadId });
    for (const method of ["thread/start", "thread/resume"]) {
      expect(mock.requests.find((r) => r.method === method)?.params).toMatchObject({
        sandbox: "danger-full-access",
        approvalPolicy: "never",
      });
    }
  });

  it("does not silently start direct chat with reduced permissions", async () => {
    mock.policy = { type: "workspaceWrite", networkAccess: false };
    await expect(runtime.runTurn({ ...options, fullAccess: true })).rejects.toThrow("did not enable full access");
    mock.policy = { type: "dangerFullAccess", networkAccess: true };
    mock.approvalPolicy = "on-request";
    await expect(runtime.runTurn({ ...options, fullAccess: true })).rejects.toThrow("did not enable full access");
    expect(mock.requests.some((r) => r.method === "turn/start")).toBe(false);
  });

  it("passes app-owned images as native image inputs", async () => {
    mock.onTurn = (request) => complete(mock, request, "I see the screenshot.");
    const path = join(options.cwd, "attachment.png");
    await runtime.runTurn({ ...options, localImages: [path] });
    expect(mock.requests.find((r) => r.method === "turn/start")?.params).toMatchObject({
      input: [
        { type: "text", text: options.prompt, text_elements: [] },
        { type: "localImage", path },
      ],
    });
  });

  it("routes local Codex approvals to the user only for the active turn", async () => {
    const approve = vi.fn(async (kind: string) => kind !== "file");
    const permissions = { network: { enabled: true }, fileSystem: null };
    mock.onTurn = (request) => {
      const turnId = `turn-${request.id}`;
      const scope = { threadId: request.params?.threadId, turnId };
      mock.send({
        id: "stale", method: "item/commandExecution/requestApproval",
        params: { ...scope, turnId: "old-turn", command: "wrong command" },
      });
      mock.send({
        id: "command", method: "item/commandExecution/requestApproval",
        params: { ...scope, command: "glab mr view 826", availableDecisions: ["accept", "decline"] },
      });
      mock.send({ id: "files", method: "item/fileChange/requestApproval", params: scope });
      mock.send({
        id: "network", method: "item/permissions/requestApproval",
        params: { ...scope, permissions },
      });
      mock.respond(request.id, { turn: { id: turnId } });
      void mock.clientResponse("network").then(() => complete(mock, request, "Found comments.", true));
    };

    await expect(runtime.runTurn({ ...options, approve })).resolves.toMatchObject({ text: "Found comments." });
    expect(approve.mock.calls.map(([kind]) => kind)).toEqual(["command", "file", "permissions"]);
    expect(approve).toHaveBeenCalledWith("command", expect.stringContaining("glab mr view 826"), expect.any(AbortSignal));
    for (const id of ["stale", "files"]) {
      await expect(mock.clientResponse(id)).resolves.toMatchObject({ result: { decision: "decline" } });
    }
    await expect(mock.clientResponse("command")).resolves.toMatchObject({ result: { decision: "accept" } });
    await expect(mock.clientResponse("network")).resolves.toEqual({
      id: "network", result: { permissions: { network: permissions.network }, scope: "turn" },
    });
  });

  it("does not grant a pending approval after cancellation", async () => {
    const controller = new AbortController();
    const approve = vi.fn(async () => {
      controller.abort();
      return true;
    });
    mock.onTurn = (request) => {
      const turnId = `turn-${request.id}`;
      mock.respond(request.id, { turn: { id: turnId } });
      mock.send({
        id: "cancelled-approval", method: "item/commandExecution/requestApproval",
        params: { threadId: request.params?.threadId, turnId, command: "git status" },
      });
    };

    await expect(runtime.runTurn({ ...options, approve, signal: controller.signal }))
      .rejects.toMatchObject({ name: "AbortError" });
    expect(approve).toHaveBeenCalledOnce();
    await expect(mock.clientResponse("cancelled-approval")).resolves.toMatchObject({
      result: { decision: "decline" },
    });
  });

  it("provides one scoped publishing attempt even for calls before turn/start returns", async () => {
    const publishReviewComment = vi.fn(async () => ({ success: true, message: "Published." }));
    mock.onTurn = (request) => {
      requestComment(mock, request, "wrong-thread", { threadId: "other-thread" });
      requestComment(mock, request, "wrong-turn", { turnId: "other-turn" });
      requestComment(mock, request, "wrong-namespace", { namespace: "unknown" });
      requestComment(mock, request, "wrong-tool", { tool: "other-tool" });
      requestComment(mock, request, "target-override", {
        arguments: { body: "Valid body", newPath: "another/file.ts" },
      });
      requestComment(mock, request, "quick-action", {
        arguments: { body: "Valid paragraph.\n\n  /close" },
      });
      requestComment(mock, request, "valid-call");
      requestComment(mock, request, "replayed-call", { callId: "valid-call" });
      requestComment(mock, request, "second-comment");
      mock.respond(request.id, { turn: { id: `turn-${request.id}` } });
      void mock.clientResponse("valid-call").then(() => complete(mock, request, "Published.", true));
    };

    await expect(runtime.runTurn({ ...options, publishReviewComment })).resolves.toMatchObject({
      text: "Published.",
    });
    expect(publishReviewComment).toHaveBeenCalledExactlyOnceWith("Why expose this constant?", expect.any(AbortSignal));
    expect(mock.requests.find((r) => r.method === "thread/start")?.params).toMatchObject({
      ephemeral: true,
      dynamicTools: [{
        type: "function",
        name: "publish_review_comment",
        inputSchema: { required: ["body"], additionalProperties: false },
      }],
    });
    for (const id of ["valid-call", "replayed-call"]) {
      await expect(mock.clientResponse(id)).resolves.toMatchObject({
        result: { success: true, contentItems: [{ type: "inputText", text: "Published." }] },
      });
    }
    for (const id of ["wrong-thread", "wrong-turn", "wrong-namespace", "wrong-tool", "target-override", "quick-action", "second-comment"]) {
      await expect(mock.clientResponse(id)).resolves.toMatchObject({ result: { success: false } });
    }
    await expect(runtime.runTurn({ ...options, threadId: "thread-1", publishReviewComment }))
      .rejects.toThrow("must start a new Codex thread");
  });

  it("cancels an in-flight publication and rejects tool calls after the turn ends", async () => {
    const controller = new AbortController();
    let turnRequest: Request | undefined;
    mock.onTurn = (request) => {
      turnRequest = request;
      mock.respond(request.id, { turn: { id: `turn-${request.id}` } });
      requestComment(mock, request, "in-flight");
    };
    let markPublishing: (signal: AbortSignal) => void = () => {};
    const publishingStarted = new Promise<AbortSignal>((resolve) => {
      markPublishing = resolve;
    });
    const publishReviewComment = vi.fn((_body: string, signal: AbortSignal) => {
      markPublishing(signal);
      return new Promise<{ success: boolean; message: string }>((resolve) => {
        signal.addEventListener("abort", () => resolve({ success: false, message: "Cancelled." }), { once: true });
      });
    });
    const run = runtime.runTurn({ ...options, signal: controller.signal, publishReviewComment });
    const toolSignal = await publishingStarted;
    expect(toolSignal.aborted).toBe(false);
    controller.abort();
    expect(toolSignal.aborted).toBe(true);
    await expect(run).rejects.toMatchObject({ name: "AbortError" });
    await expect(mock.clientResponse("in-flight")).resolves.toMatchObject({ result: { success: false } });
    requestComment(mock, turnRequest as Request, "late-call");
    await expect(mock.clientResponse("late-call")).resolves.toMatchObject({ result: { success: false } });
    expect(publishReviewComment).toHaveBeenCalledTimes(1);
  });

  it("registers only scoped Git and comment tools and refuses duplicate writes", async () => {
    const write = { message: "Fix review", paths: ["large.conf"] };
    const commitReviewChanges = vi.fn(async () => ({ success: true, message: "Pushed." }));
    mock.policy = { type: "workspaceWrite", networkAccess: false };
    const publishReviewComment = vi.fn(async () => ({ success: true, message: "Published." }));
    mock.onTurn = (request) => {
      requestCommit(mock, request, "wrong-git-thread", write, { threadId: "other-thread" });
      requestCommit(mock, request, "wrong-git-turn", write, { turnId: "other-turn" });
      requestCommit(mock, request, "wrong-git-namespace", write, { namespace: "external" });
      requestForge(mock, request, "removed-forge-api", { method: "GET", path: "/api/v4/user" });
      requestCommit(mock, request, "git-write", write);
      requestCommit(mock, request, "second-write", write);
      requestCommit(mock, request, "replay-write", write, { callId: "git-write" });
      requestComment(mock, request, "one-comment");
      mock.respond(request.id, { turn: { id: `turn-${request.id}` } });
      void Promise.all([
        mock.clientResponse("second-write"), mock.clientResponse("git-write"),
        mock.clientResponse("replay-write"), mock.clientResponse("one-comment"),
      ]).then(() => complete(mock, request, "Done.", true));
    };

    await expect(runtime.runTurn({ ...options, commitReviewChanges, publishReviewComment })).resolves.toMatchObject({
      text: "Done.",
    });
    expect(commitReviewChanges.mock.calls).toEqual([
      [write, expect.any(AbortSignal)],
    ]);
    expect(publishReviewComment).toHaveBeenCalledExactlyOnceWith(
      "Why expose this constant?", expect.any(AbortSignal),
    );
    expect(mock.requests.find((r) => r.method === "thread/start")?.params).toMatchObject({
      ephemeral: true,
      dynamicTools: [
        { name: "publish_review_comment" },
        { name: "commit_review_changes", inputSchema: { required: ["paths"] } },
      ],
    });
    expect(mock.requests.find((r) => r.method === "turn/start")?.params)
      .not.toHaveProperty("sandboxPolicy");
    for (const id of ["git-write", "replay-write"]) {
      await expect(mock.clientResponse(id)).resolves.toMatchObject({
        result: { success: true, contentItems: [{ type: "inputText", text: "Pushed." }] },
      });
    }
    for (const id of ["wrong-git-thread", "wrong-git-turn", "wrong-git-namespace", "second-write", "removed-forge-api"]) {
      await expect(mock.clientResponse(id)).resolves.toMatchObject({ result: { success: false } });
    }
    await expect(runtime.runTurn({ ...options, threadId: "thread-1", commitReviewChanges }))
      .rejects.toThrow("must start a new Codex thread");
  });

  it.each([
    { option: "readPipeline", tool: "read_review_pipeline", message: "tests failed: bad lockfile" },
    { option: "readDiscussions", tool: "read_review_discussions", message: "Please add a test" },
  ])("reads $option through a scoped tool without registering a Git write tool", async ({ option, tool, message }) => {
    const read = vi.fn(async () => ({ success: true, message }));
    mock.onTurn = (request) => {
      for (const id of ["wrong-turn", "ci-read", "ci-replay"]) {
        requestComment(mock, request, id, {
          tool,
          arguments: {},
          ...(id === "wrong-turn" ? { turnId: "another-turn" } : {}),
        });
      }
      mock.respond(request.id, { turn: { id: `turn-${request.id}` } });
      void mock.clientResponse("ci-replay").then(() => complete(mock, request, "Found the failure.", true));
    };
    await expect(runtime.runTurn({ ...options, [option]: read })).resolves.toMatchObject({ text: "Found the failure." });
    expect(read).toHaveBeenCalledExactlyOnceWith(expect.any(AbortSignal));
    expect(mock.requests.find((r) => r.method === "thread/start")?.params).toMatchObject({
      ephemeral: true,
      dynamicTools: [{ name: tool }],
    });
    await expect(mock.clientResponse("wrong-turn")).resolves.toMatchObject({ result: { success: false } });
    await expect(mock.clientResponse("ci-read")).resolves.toMatchObject({
      result: { success: true, contentItems: [{ type: "inputText", text: message }] },
    });
  });

  it("cancels in-flight Git writes and does not silently enable comment publication", async () => {
    const controller = new AbortController();
    const input = { paths: [], push: true };
    mock.policy = { type: "workspaceWrite", networkAccess: false };
    let turnRequest: Request | undefined;
    mock.onTurn = (request) => {
      turnRequest = request;
      mock.respond(request.id, { turn: { id: `turn-${request.id}` } });
      requestComment(mock, request, "unexpected-comment");
      requestCommit(mock, request, "git-in-flight", input);
    };
    let markStarted: (signal: AbortSignal) => void = () => {};
    const started = new Promise<AbortSignal>((resolve) => { markStarted = resolve; });
    const commitReviewChanges = vi.fn((_input: unknown, signal: AbortSignal) => {
      markStarted(signal);
      return new Promise<{ success: boolean; message: string }>((_resolve, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      });
    });
    const run = runtime.runTurn({ ...options, signal: controller.signal, commitReviewChanges });
    const toolSignal = await started;
    controller.abort();
    expect(toolSignal.aborted).toBe(true);
    await expect(run).rejects.toMatchObject({ name: "AbortError" });
    requestCommit(mock, turnRequest as Request, "late-git", input);
    for (const id of ["unexpected-comment", "git-in-flight", "late-git"]) {
      await expect(mock.clientResponse(id)).resolves.toMatchObject({ result: { success: false } });
    }
    expect(commitReviewChanges).toHaveBeenCalledExactlyOnceWith(input, expect.any(AbortSignal));
    expect(mock.requests.find((r) => r.method === "thread/start")?.params?.dynamicTools)
      .toEqual([expect.objectContaining({ name: "commit_review_changes" })]);
  });

  it("uses the configured provider and lists only supported public model metadata", async () => {
    mock.modelConfig = { model: "second", model_provider: "custom-provider" };
    mock.modelPages = {
      "": {
        data: [
          model("first", ["medium"], { isDefault: true, availableAccessPrograms: { internal: true } }),
          model("hidden", ["high"], { hidden: true }),
          model("invalid choice", ["high"]),
        ],
        nextCursor: "page-2",
      },
      "page-2": {
        data: [
          model("first", ["medium"]),
          model("second", ["low", "provider-native", "low", "not selectable"], { description: "Config default" }),
        ],
        nextCursor: null,
      },
    };
    await expect(runtime.listModels(options.executable)).resolves.toEqual([
      { id: "first", label: "FIRST", reasoningEfforts: ["medium"], defaultReasoningEffort: "medium" },
      {
        id: "second",
        label: "SECOND",
        description: "Config default",
        reasoningEfforts: ["low", "provider-native"],
        defaultReasoningEffort: "low",
        isDefault: true,
      },
    ]);
    const list = mock.requests.filter((r) => r.method === "model/list");
    expect(list).toHaveLength(2);
    expect(list[0].params).toMatchObject({ modelProvider: "custom-provider", includeHidden: false });
    expect(list[1].params).toMatchObject({ cursor: "page-2" });
  });

  it("applies selected settings in new turns and restores the CLI default on a resumed thread", async () => {
    mock.modelConfig = { model: "main-model", model_reasoning_effort: "medium" };
    mock.modelPages = {
      "": {
        data: [model("main-model", ["low", "medium"]), model("search-model", ["low", "high"])],
      },
    };
    mock.onTurn = (request) => complete(mock, request, "Done.");
    const reply = await runtime.runTurn({ ...options, model: "search-model", effort: "high" });
    const firstThread = mock.requests.find((request) => request.method === "thread/start");
    const firstTurn = mock.requests.find((request) => request.method === "turn/start");
    expect(firstThread?.params).toMatchObject({
      model: "search-model",
      config: { model_reasoning_effort: "high" },
    });
    expect(firstTurn?.params).toMatchObject({ model: "search-model", effort: "high" });

    await runtime.runTurn({ ...options, threadId: reply.threadId });
    const resumedThread = mock.requests.find((request) => request.method === "thread/resume");
    expect(resumedThread?.params).toMatchObject({
      model: "main-model",
      config: { model_reasoning_effort: "medium" },
    });
    expect(mock.requests.filter((request) => request.method === "turn/start").at(-1)?.params)
      .toMatchObject({ model: "main-model", effort: "medium" });
    await runtime.runTurn({ ...options, threadId: reply.threadId });
    const repeated = mock.requests.filter((request) => request.method === "turn/start").at(-1)?.params;
    expect(repeated).not.toHaveProperty("model");
    expect(repeated).not.toHaveProperty("effort");
  });

  it("allows an effort-only override for the default and rejects a model's unsupported effort before starting a turn", async () => {
    mock.modelPages = { "": { data: [model("main-model", ["low", "medium"], { isDefault: true })] } };
    mock.onTurn = (request) => complete(mock, request, "Done.");
    await expect(runtime.runTurn({ ...options, effort: "medium" })).resolves.toMatchObject({ text: "Done." });
    const turn = mock.requests.find((request) => request.method === "turn/start");
    expect(turn?.params).toMatchObject({ effort: "medium" });
    expect(turn?.params).not.toHaveProperty("model");
    await expect(runtime.runTurn({ ...options, model: "main-model", effort: "high" }))
      .rejects.toThrow("does not support this reasoning effort");
    expect(mock.requests.filter((request) => request.method === "turn/start")).toHaveLength(1);
  });

  it("interrupts the right turn if the user stops while turn/start is pending", async () => {
    const abort = new AbortController();
    mock.onTurn = (request) => {
      abort.abort();
      mock.respond(request.id, { turn: { id: "running-turn" } });
    };
    await expect(
      runtime.runTurn({ ...options, signal: abort.signal }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(mock.requests).toContainEqual(
      expect.objectContaining({
        method: "turn/interrupt",
        params: { threadId: "thread-1", turnId: "running-turn" },
      }),
    );
    expect(mock.kill).not.toHaveBeenCalled();
  });

  it("rejects a thread if the server opens it in the wrong workspace", async () => {
    mock.openedCwd = dirname(options.cwd);
    await expect(runtime.runTurn(options)).rejects.toThrow("unexpected workspace");
    expect(mock.requests.some((r) => r.method === "turn/start")).toBe(false);
  });

  it("does not load someone else’s thread into the requested workspace", async () => {
    mock.threadCwd = dirname(options.cwd);
    await expect(
      runtime.runTurn({ ...options, threadId: "other-thread" }),
    ).rejects.toThrow("thread belongs to another workspace");
    expect(mock.requests.some((request) => request.method === "thread/resume")).toBe(
      false,
    );
  });

  it("rejects a pending turn on process exit and reconnects for a subsequent request", async () => {
    mock.onTurn = () => mock.emit("exit", 1);
    await expect(runtime.runTurn(options)).rejects.toThrow(
      "Codex App Server stopped (1)",
    );
    const replacement = new MockCodex();
    replacement.onTurn = (request) => complete(replacement, request, "Recovered.");
    mockSpawn.mockReturnValue(replacement as unknown as ReturnType<typeof spawn>);
    await expect(runtime.runTurn(options)).resolves.toMatchObject({ text: "Recovered." });
    expect(mockSpawn).toHaveBeenCalledTimes(2);
  });
});
