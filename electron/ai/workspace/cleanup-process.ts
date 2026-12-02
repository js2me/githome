import { utilityProcess } from "electron";
import type {
  WorkspaceCleanupMessage,
  WorkspaceCleanupRequest,
} from "./maintenance/protocol";

export function runWorkspaceCleanup(
  workerPath: string,
  request: WorkspaceCleanupRequest,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  return new Promise<Extract<WorkspaceCleanupMessage, { ok: true }>["result"]>((resolve, reject) => {
    const worker = utilityProcess.fork(workerPath, [], {
      serviceName: "GitHome workspace cleanup",
      stdio: "ignore",
    });
    let message: WorkspaceCleanupMessage | undefined;
    const abort = () => worker.kill();
    signal.addEventListener("abort", abort, { once: true });
    worker.once("spawn", () => {
      if (signal.aborted) {
        abort();
        return;
      }
      try {
        worker.postMessage(request);
      } catch {
        worker.kill();
      }
    });
    worker.once("message", (result: WorkspaceCleanupMessage) => {
      message = result;
    });
    worker.once("error", () => {
      // Electron also emits exit after a fatal utility process error.
      message = undefined;
    });
    // Do not release the cache barrier until the child has stopped touching the disk.
    worker.once("exit", (code) => {
      signal.removeEventListener("abort", abort);
      if (signal.aborted) reject(signal.reason);
      else if (code === 0 && message?.ok) resolve(message.result);
      else reject(new Error("The AI workspace cleanup process failed"));
    });
    if (signal.aborted) abort();
  });
}
