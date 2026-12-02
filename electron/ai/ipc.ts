import { ipcMain, powerMonitor, type BrowserWindow, type IpcMainInvokeEvent } from "electron";
import type { AiTurnEvent, AiTurnResult } from "../../src/shared/lib/ai/types";
import { createEmbeddedForgeCaller } from "../agent-proxy/embedded";
import { CodexRuntime } from "./codex";
import { getDeveloperInstructions, getPrompt } from "./prompt";
import { isAiId, readAiTurnRequest } from "./request";
import { createReviewCommentReservation, ReviewCommentPublication } from "./review-comment";
import { WorkspaceCleanupScheduler } from "./scheduler";
import { runWorkspaceCleanup } from "./workspace/cleanup-process";
import { ReviewWorkspaceCache } from "./workspace/workspace";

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
    if (isAiId(requestId)) active.get(`${contents.id}:${requestId}`)?.controller.abort();
  });
  ipcMain.handle("ai:review-comment:finish", (event, requestId: unknown, callId: unknown, result: unknown) => {
    const contents = authorize(event);
    if (
      isAiId(requestId) && isAiId(callId) &&
      (result === "published" || result === "unavailable" || result === "failed")
    ) {
      active.get(`${contents.id}:${requestId}`)?.comment?.finish(callId, result);
    }
  });
  ipcMain.handle("ai:run", async (event, input: unknown): Promise<AiTurnResult> => {
    const contents = authorize(event);
    const request = readAiTurnRequest(input);
    const { requestId } = request;
    const key = `${contents.id}:${requestId}`;
    if (active.has(key)) throw new Error("This Codex request is already running");
    const controller = new AbortController();

    const send = (update: AiTurnEvent) => {
      if (controller.signal.aborted || contents.isDestroyed() || !isLocal(contents.getURL())) return false;
      contents.send("ai:event", update);
      return true;
    };
    const reserveReviewComment = request.canPublishComment ? createReviewCommentReservation() : undefined;
    const comment = request.canPublishComment
      ? new ReviewCommentPublication(
          (callId, body) => send({ requestId, type: "publish-review-comment", callId, body }),
          reserveReviewComment,
        )
      : undefined;
    active.set(key, { controller, comment });
    const abort = () => controller.abort();
    contents.once("destroyed", abort);

    let stage: "workspace" | "codex" = "workspace";
    try {
      const forgeRequest = request.forge && createEmbeddedForgeCaller(request.forge, controller.signal, undefined, {
        exactInlineReview: comment ? request.forge.reviewNumber : undefined,
        reserveReviewComment,
      });
      if (!forgeRequest) request.forge = undefined;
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
          forgeRequest,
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
