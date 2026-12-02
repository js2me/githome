import { cleanupExpiredWorktrees } from "../cleanup";
import { isWorkspaceCleanupRequest, type WorkspaceCleanupMessage } from "./protocol";

const port = process.parentPort;
if (!port) throw new Error("Workspace cleanup must run as an Electron utility process");

port.once("message", async ({ data }) => {
  let reply: WorkspaceCleanupMessage = { ok: false };
  if (isWorkspaceCleanupRequest(data)) {
    try {
      reply = { ok: true, result: await cleanupExpiredWorktrees(data) };
    } catch {
      // Send only a stable failure indication and never disclose workspace paths.
    }
  }
  port.postMessage(reply);
  setImmediate(() => process.exit(reply.ok ? 0 : 1));
});
