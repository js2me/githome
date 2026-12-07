import { realpath } from "node:fs/promises";
import { isAbsolute, relative } from "node:path";
import type { CodexModel, CodexModelSelection } from "../../../src/shared/lib/ai/types";
import { type CodexStatus, findCodex, getCodexStatus } from "./executable";
import {
  listCodexModels,
  readCodexConfig,
  resolveTurnModel,
  type SavedModelOptions,
} from "./models";
import { CodexRpc } from "./rpc";
import type { ApprovalPrompt } from "./tools/approve";
import { type CodexHostTools, listHostTools } from "./tools/turn-tools";
import { codexAbortError, runCodexTurn } from "./turn";

export type { CodexStatus } from "./executable";

export interface CodexTurnOptions extends CodexModelSelection, CodexHostTools {
  executable?: string;
  cwd: string;
  threadId?: string;
  fullAccess?: true;
  prompt: string;
  localImages?: string[];
  developerInstructions?: string;
  approve?: ApprovalPrompt;
  signal?: AbortSignal;
  onThread: (threadId: string) => void;
  onDelta: (delta: string) => void;
}

interface CodexThread {
  thread?: SavedModelOptions & { id?: string; cwd?: string };
  cwd?: string;
  approvalPolicy?: string;
  sandbox?: { type?: string };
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

  async listModels(executable?: string): Promise<CodexModel[]> {
    const rpc = await this.connect(executable);
    return listCodexModels(rpc, await readCodexConfig(rpc));
  }

  async runTurn(options: CodexTurnOptions): Promise<{ threadId: string; text: string }> {
    const {
      prompt, executable, signal, onThread, onDelta, publishReviewComment, commitReviewChanges, readPipeline, readDiscussions,
    } = options;
    const dynamicTools = listHostTools(options);
    if (options.threadId && dynamicTools.length)
      throw new Error("A turn with GitHome tools must start a new Codex thread.");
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
      let previousSettings: SavedModelOptions | undefined;
      if (previousThreadId) {
        // A renderer-supplied Codex ID must already belong to this GitHome worktree.
        const previous = await rpc.request<CodexThread>("thread/read", {
          threadId: previousThreadId,
          includeTurns: false,
        });
        if (!previous.thread?.cwd || relative(cwd, previous.thread.cwd)) {
          throw new Error("The Codex thread belongs to another workspace.");
        }
        previousSettings = previous.thread;
      }
      const config = await readCodexConfig(rpc, cwd);
      if (signal?.aborted) throw codexAbortError();
      const modelOptions = await resolveTurnModel(rpc, config, options, previousSettings);
      if (signal?.aborted) throw codexAbortError();
      const opened = await rpc.request<CodexThread>(
        previousThreadId ? "thread/resume" : "thread/start",
        {
          ...(previousThreadId ? { threadId: previousThreadId, excludeTurns: true } : {}),
          cwd,
          ...(options.fullAccess ? { sandbox: "danger-full-access", approvalPolicy: "never" } : {}),
          developerInstructions: options.developerInstructions,
          ...(modelOptions.model ? { model: modelOptions.model } : {}),
          ...(modelOptions.effort
            ? { config: { model_reasoning_effort: modelOptions.effort } }
            : {}),
          ...(dynamicTools.length ? { ephemeral: true, dynamicTools } : {}),
        },
      );
      const threadId = opened.thread?.id;
      if (!threadId || (previousThreadId && previousThreadId !== threadId)) {
        throw new Error("Codex App Server did not return the expected thread.");
      }
      if (!opened.cwd || relative(cwd, opened.cwd))
        throw new Error("Codex opened the thread in an unexpected workspace.");
      if (options.fullAccess &&
        (opened.sandbox?.type !== "dangerFullAccess" || opened.approvalPolicy !== "never"))
        throw new Error("Codex did not enable full access for this chat.");
      openedThreadId = threadId;
      this.activeThreads.add(threadId);
      const text = await runCodexTurn(rpc, {
        ...modelOptions,
        threadId,
        cwd,
        prompt,
        fullAccess: options.fullAccess,
        localImages: options.localImages,
        signal,
        approve: options.approve,
        publishReviewComment,
        commitReviewChanges,
        readPipeline,
        readDiscussions,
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
