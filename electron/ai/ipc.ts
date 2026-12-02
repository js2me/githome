import { ipcMain, powerMonitor, type BrowserWindow, type IpcMainInvokeEvent } from "electron";
import {
  type AiTurnEvent,
  type AiTurnRequest,
  type AiTurnResult,
  isCodexOption,
  isCodexSystemPrompt,
} from "../../src/shared/lib/ai/types";
import { isLanguage } from "../../src/shared/lib/i18n/language";
import { CodexRuntime } from "./codex";
import { getDeveloperInstructions, getPrompt } from "./prompt";
import { ReviewCommentPublication } from "./review-comment";
import { WorkspaceCleanupScheduler } from "./scheduler";
import { runWorkspaceCleanup } from "./workspace/cleanup-process";
import { ReviewWorkspaceCache } from "./workspace/workspace";

const isId = (value: unknown): value is string =>
  typeof value === "string" && /^[\w-]{1,128}$/.test(value);

const isText = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= max && !value.includes("\0");

function readRequest(value: unknown): AiTurnRequest {
  const request = value as Partial<AiTurnRequest> | null | undefined;
  const workspace = request?.workspace;
  if (!request ||
    !isId(request.requestId) ||
    (request.task !== "discuss" && request.task !== "search") ||
    (request.model !== undefined && !isCodexOption(request.model)) ||
    (request.effort !== undefined && !isCodexOption(request.effort)) ||
    (request.threadId !== undefined && !isId(request.threadId)) ||
    (request.canPublishComment !== undefined && typeof request.canPublishComment !== "boolean") ||
    (request.canPublishComment && request.threadId !== undefined) ||
    !isCodexSystemPrompt(request.systemPrompt) ||
    !isLanguage(request.language) ||
    !isText(request.question, 8000) ||
    !isText(request.context, 96_000) ||
    !workspace ||
    !isText(workspace.repositoryUrl, 4096) ||
    !isText(workspace.revision, 64) ||
    !isText(workspace.cacheScope, 1000) ||
    (workspace.fetchRef !== undefined && !isText(workspace.fetchRef, 4096)) ||
    (workspace.credentials !== undefined &&
      (!isText(workspace.credentials?.username, 1024) ||
       !isText(workspace.credentials?.token, 8192)))
  ) {
    throw new Error("Invalid Codex turn request");
  }
  return request as AiTurnRequest;
}

export function setupAi(
  {
    cacheDirectory,
    cleanupSettingsFile,
    cleanupWorkerPath,
  }: { cacheDirectory: string; cleanupSettingsFile: string; cleanupWorkerPath: string },
  getWindow: () => BrowserWindow | null,
  getOrigin: () => string | undefined,
) {
  const runtime = new CodexRuntime();
  const cache = new ReviewWorkspaceCache(cacheDirectory);
  const cleanup = new WorkspaceCleanupScheduler(cleanupSettingsFile, (expiresBefore, signal) =>
    cache.maintain((protectedWorktrees) =>
      runWorkspaceCleanup(
        cleanupWorkerPath,
        { cacheDirectory, expiresBefore, protectedWorktrees },
        signal,
      ),
    ),
  );
  const resumeCleanup = () => cleanup.refresh();
  powerMonitor.on("resume", resumeCleanup);
  const active = new Map<string, { controller: AbortController; comment?: ReviewCommentPublication }>();

  const isLocal = (url: string) => {
    if (!URL.canParse(url)) return false;
    const { origin, pathname } = new URL(url);
    return origin === getOrigin() &&
      !pathname.startsWith("/git-proxy/") && !pathname.startsWith("/forge-proxy/");
  };

  function authorize(event: IpcMainInvokeEvent) {
    const frame = event.senderFrame;
    if (
      event.sender !== getWindow()?.webContents ||
      !frame || frame !== event.sender.mainFrame ||
      !isLocal(frame.url)
    ) {
      throw new Error("Codex is only available in the GitHome window");
    }
    return event.sender;
  }

  ipcMain.handle("ai:status", (event) => {
    authorize(event);
    return runtime.status();
  });
  ipcMain.handle("ai:models", async (event) => {
    authorize(event);
    try {
      return await runtime.listModels();
    } catch {
      throw new Error("Could not read the Codex model catalog");
    }
  });
  ipcMain.handle("ai:cleanup-settings", (event) => {
    authorize(event);
    return cleanup.getSettings();
  });
  ipcMain.handle("ai:cleanup-settings:set", (event, input: unknown) => {
    authorize(event);
    return cleanup.setSettings(input);
  });
  ipcMain.handle("ai:cancel", (event, requestId: unknown) => {
    const contents = authorize(event);
    if (isId(requestId)) active.get(`${contents.id}:${requestId}`)?.controller.abort();
  });
  ipcMain.handle("ai:review-comment:finish", (event, requestId: unknown, callId: unknown, result: unknown) => {
    const contents = authorize(event);
    if (
      isId(requestId) && isId(callId) &&
      (result === "published" || result === "unavailable" || result === "failed")
    ) {
      active.get(`${contents.id}:${requestId}`)?.comment?.finish(callId, result);
    }
  });
  ipcMain.handle("ai:run", async (event, input: unknown): Promise<AiTurnResult> => {
    const contents = authorize(event);
    const request = readRequest(input);
    const { requestId } = request;
    const key = `${contents.id}:${requestId}`;
    if (active.has(key)) throw new Error("This Codex request is already running");
    const controller = new AbortController();

    const send = (update: AiTurnEvent) => {
      if (controller.signal.aborted || contents.isDestroyed() || !isLocal(contents.getURL())) return false;
      contents.send("ai:event", update);
      return true;
    };
    const comment = request.canPublishComment
      ? new ReviewCommentPublication((callId, body) =>
          send({ requestId, type: "publish-review-comment", callId, body }))
      : undefined;
    active.set(key, { controller, comment });
    const abort = () => controller.abort();
    contents.once("destroyed", abort);

    let stage: "workspace" | "codex" = "workspace";
    try {
      const result = await cache.useCheckout(request.workspace, controller.signal, (cwd) => {
        stage = "codex";
        send({ requestId, type: "running" });
        return runtime.runTurn({
          cwd,
          threadId: request.threadId,
          prompt: getPrompt(request),
          developerInstructions: getDeveloperInstructions(request),
          model: request.model,
          effort: request.effort,
          signal: controller.signal,
          publishReviewComment: comment?.publish,
          onThread: () => {},
          onDelta: (delta) => send({ requestId, type: "delta", delta }),
        });
      });
      return controller.signal.aborted
        ? { status: "cancelled" }
        : { status: "ok", ...result };
    } catch {
      return controller.signal.aborted
        ? { status: "cancelled" }
        : { status: "error", stage };
    } finally {
      comment?.close();
      active.delete(key);
      contents.removeListener("destroyed", abort);
    }
  });

  return () => {
    for (const { controller } of active.values()) controller.abort();
    powerMonitor.removeListener("resume", resumeCleanup);
    cleanup.dispose();
    runtime.dispose();
  };
}
