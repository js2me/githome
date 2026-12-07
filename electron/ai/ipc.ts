import { dialog, ipcMain, powerMonitor, type BrowserWindow, type IpcMainInvokeEvent } from "electron";
import { AI_DISCUSSION_REPORT_LIMIT, AI_PIPELINE_REPORT_LIMIT, type AiTurnEvent, type AiTurnResult } from "../../src/shared/lib/ai/types";
import { CodexRuntime } from "./codex";
import { createReviewCommitter } from "./codex/tools/commit-review-changes";
import { ReviewDataRead } from "./codex/tools/read-review-data";
import { storeAiMedia } from "./media/store";
import { getDeveloperInstructions, getPrompt } from "./prompt";
import { isAiId, readAiTurnRequest } from "./request";
import { ReviewCommentPublication } from "./review-comment";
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
  const active = new Map<string, {
    controller: AbortController;
    comment?: ReviewCommentPublication;
    pipeline?: ReviewDataRead;
    discussions?: ReviewDataRead;
  }>();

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
  ipcMain.handle("ai:pipeline:finish", (event, requestId: unknown, callId: unknown, report: unknown) => {
    const contents = authorize(event);
    if (isAiId(requestId) && isAiId(callId))
      active.get(`${contents.id}:${requestId}`)?.pipeline?.finish(callId, report);
  });
  ipcMain.handle("ai:discussions:finish", (event, requestId: unknown, callId: unknown, report: unknown) => {
    const contents = authorize(event);
    if (isAiId(requestId) && isAiId(callId))
      active.get(`${contents.id}:${requestId}`)?.discussions?.finish(callId, report);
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
    const comment = request.canPublishComment
      ? new ReviewCommentPublication(
          (callId, body) => send({ requestId, type: "publish-review-comment", callId, body }),
        )
      : undefined;
    const pipeline = request.canReadPipeline
      ? new ReviewDataRead(
          (callId) => send({ requestId, type: "read-pipeline", callId }),
          AI_PIPELINE_REPORT_LIMIT,
          "GitHome could not read the merge request pipeline from GitLab. Do not assume a job log was inspected.",
        )
      : undefined;
    const discussions = request.canReadDiscussions
      ? new ReviewDataRead(
          (callId) => send({ requestId, type: "read-discussions", callId }),
          AI_DISCUSSION_REPORT_LIMIT,
          "GitHome could not read this merge request's discussions from GitLab.",
        )
      : undefined;
    active.set(key, { controller, comment, pipeline, discussions });
    const abort = () => controller.abort();
    contents.once("destroyed", abort);

    let pushed = false;
    let keepMedia = false;
    let media: Awaited<ReturnType<typeof storeAiMedia>> | undefined;
    let stage: "workspace" | "codex" = "workspace";
    try {
      const workspace = { ...request.workspace, push: request.canEdit ? request.workspace.push : undefined };
      if (request.fullAccess && !workspace.push) {
        // An unrestricted chat must not edit the cached checkout used by read-only threads.
        workspace.cacheScope = JSON.stringify(["full-access-chat", workspace.cacheScope]);
      }
      const result = await cache.useCheckout(workspace, controller.signal, async (cwd) => {
        if (request.attachments?.length) {
          media = await storeAiMedia(cacheDirectory, request.attachments, controller.signal);
        }
        stage = "codex";
        send({ requestId, type: "running" });
        return runtime.runTurn({
          cwd,
          threadId: request.threadId,
          fullAccess: request.fullAccess,
          prompt: getPrompt(request, media?.files),
          localImages: media?.images,
          developerInstructions: getDeveloperInstructions(request),
          approve: async (kind, detail, signal) => {
            const window = getWindow();
            if (signal.aborted || !window || window.isDestroyed() ||
              window.webContents !== contents || !isLocal(contents.getURL())) return false;
            const russian = request.language === "ru";
            const message = russian
              ? { command: "Разрешить команду Codex?", file: "Разрешить изменение файлов Codex?", permissions: "Выдать Codex дополнительные разрешения?" }[kind]
              : { command: "Allow this Codex command?", file: "Allow this Codex file change?", permissions: "Grant Codex additional permissions?" }[kind];
            const result = await dialog.showMessageBox(window, {
              title: "GitHome · Codex",
              type: "question",
              message,
              detail: detail.replace(/\0/g, "\\0"),
              buttons: russian ? ["Отклонить", "Разрешить"] : ["Decline", "Allow"],
              defaultId: 0,
              cancelId: 0,
              noLink: true,
              signal,
            });
            return result.response === 1 && !contents.isDestroyed() && isLocal(contents.getURL());
          },
          model: request.model,
          effort: request.effort,
          signal: controller.signal,
          publishReviewComment: comment?.publish,
          readPipeline: pipeline?.read,
          readDiscussions: discussions?.read,
          commitReviewChanges: createReviewCommitter(cwd, workspace, () => { pushed = true; }),
          onThread: () => {},
          onDelta: (delta) => send({ requestId, type: "delta", delta }),
        });
      });
      keepMedia = !controller.signal.aborted;
      return keepMedia ? { status: "ok", ...result, pushed } : { status: "cancelled" };
    } catch {
      return controller.signal.aborted
        ? { status: "cancelled" }
        : { status: "error", stage };
    } finally {
      comment?.close();
      active.delete(key);
      contents.removeListener("destroyed", abort);
      if (!keepMedia) await media?.discard();
    }
  });

  return () => {
    for (const { controller } of active.values()) controller.abort();
    powerMonitor.removeListener("resume", resumeCleanup);
    cleanup.dispose();
    runtime.dispose();
  };
}
