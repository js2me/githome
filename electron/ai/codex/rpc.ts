import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { homedir } from "node:os";
import { createInterface } from "node:readline";
import { version } from "../../../package.json";

const REQUEST_TIMEOUT_MS = 25_000;

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
}

interface WireMessage {
  id?: string | number;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: { code?: number; message?: string };
}

type NotificationListener = (method: string, params: unknown) => void;
type CloseListener = (error: Error) => void;

type DynamicToolResult = {
  contentItems: { type: "inputText"; text: string }[];
  success: boolean;
};

export const toolResult = (success: boolean, text: string): DynamicToolResult => ({
  contentItems: [{ type: "inputText", text }],
  success,
});

type ToolCallListener = (params: unknown) => Promise<DynamicToolResult> | undefined;
type ApprovalListener = (method: string, params: unknown) => Promise<unknown> | undefined;

export class CodexRpc {
  private readonly child: ChildProcessWithoutNullStreams;
  private readonly lines: ReturnType<typeof createInterface>;
  private readonly requests = new Map<number, PendingRequest>();
  private readonly notifications = new Set<NotificationListener>();
  private readonly closeListeners = new Set<CloseListener>();
  private readonly toolCalls = new Set<ToolCallListener>();
  private readonly approvals = new Set<ApprovalListener>();
  private nextId = 1;
  private endError?: Error;

  constructor(command: string) {
    this.child = spawn(
      command,
      ["app-server"],
      {
        cwd: homedir(),
        shell: false,
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true,
      },
    );
    this.lines = createInterface({ input: this.child.stdout, crlfDelay: Infinity });
    this.lines.on("line", (line) => this.handleLine(line));
    this.child.stderr.resume();
    this.child.once("error", () =>
      this.close(new Error("Could not start Codex App Server.")),
    );
    this.child.once("exit", (code, signal) => {
      this.close(new Error(`Codex App Server stopped (${code ?? signal ?? "unknown"}).`));
    });
    this.child.stdin.on("error", () => {
      this.close(new Error("The connection to Codex App Server was lost."));
    });
  }

  async initialize(): Promise<void> {
    await this.request("initialize", {
      clientInfo: { name: "githome", title: "GitHome", version },
      capabilities: { experimentalApi: true },
    });
    this.write({ method: "initialized" });
  }

  request<T>(method: string, params: unknown): Promise<T> {
    return new Promise((resolve, reject) => {
      if (this.endError) return reject(this.endError);
      const id = this.nextId++;
      const timer = setTimeout(() => {
        this.close(new Error(`Codex App Server did not respond to ${method}.`));
      }, REQUEST_TIMEOUT_MS);
      timer.unref();
      this.requests.set(id, { resolve: (value) => resolve(value as T), reject, timer });
      try {
        this.write({ id, method, params });
      } catch {
        this.close(new Error("The connection to Codex App Server was lost."));
      }
    });
  }

  subscribe(listener: NotificationListener, onClose: CloseListener): () => void {
    if (this.endError) {
      onClose(this.endError);
      return () => {};
    }
    this.notifications.add(listener);
    this.closeListeners.add(onClose);
    return () => {
      this.notifications.delete(listener);
      this.closeListeners.delete(onClose);
    };
  }

  subscribeToolCalls(listener: ToolCallListener): () => void {
    if (!this.endError) this.toolCalls.add(listener);
    return () => this.toolCalls.delete(listener);
  }

  subscribeApprovals(listener: ApprovalListener): () => void {
    if (!this.endError) this.approvals.add(listener);
    return () => this.approvals.delete(listener);
  }

  close(error = new Error("Codex App Server connection closed.")): void {
    if (this.endError) return;
    this.endError = error;
    this.lines.close();
    this.child.kill();
    for (const request of this.requests.values()) {
      clearTimeout(request.timer);
      request.reject(error);
    }
    this.requests.clear();
    this.notifications.clear();
    this.toolCalls.clear();
    this.approvals.clear();
    for (const listener of this.closeListeners) listener(error);
    this.closeListeners.clear();
  }

  private write(message: WireMessage): void {
    if (this.endError) throw this.endError;
    this.child.stdin.write(`${JSON.stringify(message)}\n`);
  }

  private handleLine(line: string): void {
    let message: WireMessage;
    try {
      message = JSON.parse(line);
    } catch {
      this.close(new Error("Codex App Server sent an invalid JSON message."));
      return;
    }
    if (!message || typeof message !== "object") return;
    if (typeof message.method === "string") {
      if (typeof message.id === "string" || typeof message.id === "number") {
        if (message.method === "item/tool/call") {
          void this.handleToolCall(message.id, message.params);
        } else void this.handleServerRequest(message.id, message.method, message.params);
      } else {
        for (const listener of this.notifications)
          listener(message.method, message.params);
      }
      return;
    }
    if (typeof message.id !== "number") return;
    const pending = this.requests.get(message.id);
    if (!pending) return;
    this.requests.delete(message.id);
    clearTimeout(pending.timer);
    if (message.error)
      pending.reject(new Error(message.error.message ?? "Codex App Server error."));
    else pending.resolve(message.result);
  }

  private async handleToolCall(id: number | string, params: unknown): Promise<void> {
    let result: DynamicToolResult | undefined;
    try {
      for (const listener of this.toolCalls) {
        const response = listener(params);
        if (!response) continue;
        result = await response;
        break;
      }
    } catch {
      result = toolResult(false, "GitHome could not run this tool.");
    }
    if (this.endError) return;
    try {
      this.write({
        id,
        result: result ?? toolResult(false, "This tool is unavailable for this turn."),
      });
    } catch {
      this.close(new Error("The connection to Codex App Server was lost."));
    }
  }

  private async handleServerRequest(id: number | string, method: string, params: unknown) {
    try {
      for (const listener of this.approvals) {
        const response = listener(method, params);
        if (!response) continue;
        const result = await response;
        if (!this.endError) this.write({ id, result });
        return;
      }
    } catch {
      // If the prompt fails, fall through to the protocol's rejection response.
    }
    if (this.endError) return;
    switch (method) {
      case "item/commandExecution/requestApproval":
      case "item/fileChange/requestApproval":
        this.write({ id, result: { decision: "decline" } });
        break;
      case "item/permissions/requestApproval":
        this.write({ id, result: { permissions: {}, scope: "turn" } });
        break;
      case "applyPatchApproval":
      case "execCommandApproval":
        this.write({ id, result: { decision: "abort" } });
        break;
      default:
        this.write({ id, error: { code: -32601, message: "Not supported by GitHome." } });
    }
  }
}
