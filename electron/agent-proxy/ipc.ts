import { ipcMain, type BrowserWindow, type IpcMainInvokeEvent } from "electron";
import type { AgentProxyConnectionRevision } from "../../src/shared/lib/agent-proxy/types";
import { isAgentProxyId, readAgentProxyConnection } from "./connection";
import { AgentProxyServer } from "./server";

function readRevisions(value: unknown): AgentProxyConnectionRevision[] {
  if (!Array.isArray(value) || value.length > 2_000) throw new Error("Invalid GitHome connection list");
  return value.map((item: Partial<AgentProxyConnectionRevision> | null) => {
    if (!isAgentProxyId(item?.id) || (item.credentialsRevision !== undefined && !isAgentProxyId(item.credentialsRevision)))
      throw new Error("Invalid GitHome connection revision");
    return { id: item.id, credentialsRevision: item.credentialsRevision };
  });
}

export function setupAgentProxy(
  getWindow: () => BrowserWindow | null,
  getOrigin: () => string | undefined,
) {
  const server = new AgentProxyServer();
  function authorize(event: IpcMainInvokeEvent) {
    const frame = event.senderFrame;
    const url = frame ? URL.parse(frame.url) : null;
    if (event.sender !== getWindow()?.webContents || frame !== event.sender.mainFrame ||
      !url || url.origin !== getOrigin() ||
      url.pathname.startsWith("/git-proxy/") || url.pathname.startsWith("/forge-proxy/"))
      throw new Error("Agent keys can only be managed in the GitHome window");
  }

  ipcMain.handle("agent-proxy:list", (event) => {
    authorize(event);
    return server.registry.list();
  });
  ipcMain.handle("agent-proxy:create", (event, connection: unknown, mode: unknown) => {
    authorize(event);
    if (mode !== "read" && mode !== "write") throw new Error("Invalid GitHome Agent API mode");
    return server.create(readAgentProxyConnection(connection), mode);
  });
  ipcMain.handle("agent-proxy:revoke", (event, id: unknown) => {
    authorize(event);
    if (isAgentProxyId(id)) server.registry.revoke(id);
  });
  ipcMain.handle("agent-proxy:sync-connections", (event, connections: unknown) => {
    authorize(event);
    server.registry.syncConnections(readRevisions(connections));
  });
  return () => server.close();
}
