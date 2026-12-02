import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { realpath } from "node:fs/promises";
import { dirname } from "node:path";
import { PassThrough } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import { CodexRuntime } from "./index";

vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:child_process")>()),
  spawn: vi.fn(),
}));

interface Request {
  id?: number;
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
  policy = { type: "readOnly", networkAccess: false };
  onTurn?: (request: Request) => void;
  threadCwd?: unknown;

  constructor() {
    super();
    this.stdin.on("data", (chunk: Buffer) => {
      const request = JSON.parse(chunk.toString()) as Request;
      this.requests.push(request);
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

  private handle({ id, method, params }: Request): void {
    if (method === "initialize") this.respond(id, {});
    else if (method === "config/read")
      this.respond(id, { config: { mcp_servers: this.mcpServers } });
    else if (method === "thread/read")
      this.respond(id, { thread: { cwd: this.threadCwd } });
    else if (method === "thread/start" || method === "thread/resume") {
      this.threadCwd = params?.cwd;
      this.respond(id, {
        thread: { id: params?.threadId ?? "thread-1" },
        cwd: params?.cwd,
        approvalPolicy: "never",
        sandbox: this.policy,
      });
    } else if (method === "turn/start") this.onTurn?.({ id, method, params });
    else if (method === "turn/interrupt") {
      this.respond(id, {});
      this.event("turn/completed", {
        threadId: params?.threadId,
        turn: { id: params?.turnId, status: "interrupted" },
      });
    }
  }
}

const mockSpawn = vi.mocked(spawn);

function complete(mock: MockCodex, request: Request, content: string) {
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
  mock.respond(request.id, { turn: { id: turnId } });
  mock.event("item/completed", { threadId, turnId, item });
  mock.event("turn/completed", {
    threadId,
    turn: { id: turnId, status: "completed", items: [item] },
  });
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

  it("streams one scoped conversation, denies approval and resumes with the same process", async () => {
    mock.onTurn = (request) => {
      mock.send({ id: "permission", method: "item/commandExecution/requestApproval" });
      complete(mock, request, "Because the boundary changed.");
    };

    const reply = await runtime.runTurn(options);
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
    expect(mock.requests.find((r) => r.method === "thread/start")?.params).toEqual({
      cwd: options.cwd,
      sandbox: "read-only",
      approvalPolicy: "never",
      config: { mcp_servers: { example: { enabled: false } } },
    });
    expect(mock.requests.find((r) => r.method === "turn/start")?.params).toEqual({
      cwd: options.cwd,
      threadId: "thread-1",
      input: [{ type: "text", text: options.prompt, text_elements: [] }],
      approvalPolicy: "never",
      sandboxPolicy: { type: "readOnly", networkAccess: false },
    });
    await runtime.runTurn({ ...options, threadId: reply.threadId });
    expect(mockSpawn).toHaveBeenCalledTimes(1);
    expect(mock.requests.find((r) => r.method === "thread/resume")?.params).toMatchObject(
      {
        threadId: "thread-1",
        cwd: options.cwd,
        excludeTurns: true,
      },
    );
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

  it("rejects a thread if the server does not enforce read-only without network", async () => {
    mock.policy.networkAccess = true;
    await expect(runtime.runTurn(options)).rejects.toThrow("read-only policy");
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
