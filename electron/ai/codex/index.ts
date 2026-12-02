import { realpath } from "node:fs/promises";
import { isAbsolute, relative } from "node:path";
import { type CodexStatus, findCodex, getCodexStatus } from "./executable";
import { CodexRpc } from "./rpc";
import { codexAbortError, runCodexTurn } from "./turn";

export type { CodexStatus } from "./executable";

export interface CodexTurnOptions {
  executable?: string;
  cwd: string;
  threadId?: string;
  prompt: string;
  signal?: AbortSignal;
  onThread: (threadId: string) => void;
  onDelta: (delta: string) => void;
}

interface CodexThread {
  thread?: { id?: string; cwd?: string };
  cwd?: string;
  approvalPolicy?: string;
  sandbox?: { type?: string; networkAccess?: boolean };
}

interface Connection {
  command: string;
  rpc: CodexRpc;
  initialized: Promise<void>;
}

export class CodexRuntime {
  private connection?: Connection;
  private readonly activeThreads = new Set<string>();
  private disposed = false;

  status(executable?: string): Promise<CodexStatus> {
    return getCodexStatus(executable);
  }

  async runTurn(options: CodexTurnOptions): Promise<{ threadId: string; text: string }> {
    const { prompt, executable, signal, onThread, onDelta } = options;
    if (!isAbsolute(options.cwd))
      throw new Error("The Codex workspace path must be absolute.");
    const cwd = await realpath(options.cwd);
    if (signal?.aborted) throw codexAbortError();
    const rpc = await this.connect(executable, signal);
    const { threadId: previousThreadId } = options;
    let openedThreadId: string | undefined;
    if (previousThreadId) {
      if (this.activeThreads.has(previousThreadId)) {
        throw new Error(
          "Wait for the current Codex reply before asking another question.",
        );
      }
      this.activeThreads.add(previousThreadId);
    }
    try {
      if (previousThreadId) {
        // A renderer-supplied Codex ID must already belong to this GitHome worktree.
        const previous = await rpc.request<CodexThread>("thread/read", {
          threadId: previousThreadId,
          includeTurns: false,
        });
        if (!previous.thread?.cwd || relative(cwd, previous.thread.cwd)) {
          throw new Error("The Codex thread belongs to another workspace.");
        }
      }
      const { config } = await rpc.request<{
        config?: { mcp_servers?: Record<string, unknown> };
      }>("config/read", { cwd });
      if (signal?.aborted) throw codexAbortError();
      const readOnlyConfig = {
        // An empty map would merge with the user's configured servers. Disable each by name.
        mcp_servers: Object.fromEntries(
          Object.keys(config?.mcp_servers ?? {}).map((name) => [
            name,
            { enabled: false },
          ]),
        ),
      };
      const opened = await rpc.request<CodexThread>(
        previousThreadId ? "thread/resume" : "thread/start",
        {
          ...(previousThreadId ? { threadId: previousThreadId, excludeTurns: true } : {}),
          cwd,
          sandbox: "read-only",
          approvalPolicy: "never",
          config: readOnlyConfig,
        },
      );
      const threadId = opened.thread?.id;
      if (!threadId || (previousThreadId && previousThreadId !== threadId)) {
        throw new Error("Codex App Server did not return the expected thread.");
      }
      if (
        !opened.cwd ||
        relative(cwd, opened.cwd) ||
        opened.approvalPolicy !== "never" ||
        opened.sandbox?.type !== "readOnly" ||
        opened.sandbox.networkAccess !== false
      ) {
        throw new Error(
          "Codex did not apply the read-only policy in the expected workspace.",
        );
      }
      openedThreadId = threadId;
      this.activeThreads.add(threadId);
      const text = await runCodexTurn(rpc, {
        threadId,
        cwd,
        prompt,
        signal,
        onStarted: () => onThread(threadId),
        onDelta,
      });
      return { threadId, text };
    } finally {
      if (openedThreadId) this.activeThreads.delete(openedThreadId);
      if (previousThreadId) this.activeThreads.delete(previousThreadId);
    }
  }

  dispose(): void {
    this.disposed = true;
    this.connection?.rpc.close();
  }

  private async connect(executable?: string, signal?: AbortSignal): Promise<CodexRpc> {
    const command = await findCodex(executable);
    if (signal?.aborted) throw codexAbortError();
    if (this.disposed) throw new Error("Codex integration has been closed.");
    let connection = this.connection;
    if (connection?.command !== command) {
      connection?.rpc.close();
      const rpc = new CodexRpc(command);
      connection = { command, rpc, initialized: rpc.initialize() };
      this.connection = connection;
      rpc.subscribe(
        () => {},
        () => {
          if (this.connection?.rpc === rpc) this.connection = undefined;
        },
      );
    }
    try {
      await connection.initialized;
    } catch (error) {
      connection.rpc.close();
      throw error;
    }
    if (signal?.aborted) throw codexAbortError();
    return connection.rpc;
  }
}
