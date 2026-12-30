import { contextBridge, ipcRenderer } from "electron";
import type { GitHomeAgentProxyApi } from "../src/shared/lib/agent-proxy/types";
import type { AiTurnEvent, GitHomeAiApi } from "../src/shared/lib/ai/types";
import type { AppUpdateState } from "../src/shared/lib/app-update/types";

import type { LocalCloningApi } from "../src/shared/lib/local-copies/clone";
import type { DesktopNotifications } from "../src/shared/lib/notifications/contracts";
import type { LocalCopiesApi } from "../src/shared/lib/local-copies/types";

const localCopies: LocalCopiesApi = {
  findCopies: (connectionId) => ipcRenderer.invoke("local-copies:findCopies", connectionId),
  pickCopies: (connectionId) => ipcRenderer.invoke("local-copies:pickCopies", connectionId),
  registerCopy: (id, projectId, connectionId) =>
    ipcRenderer.invoke("local-copies:registerCopy", id, projectId, connectionId),
  entries: (connectionId) => ipcRenderer.invoke("local-copies:entries", connectionId),
  sync: (id, operation) => ipcRenderer.invoke("local-copies:sync", id, operation),
  compare: (id, request) => ipcRenderer.invoke("local-copies:compare", id, request),
  compareFile: (id, request, file) =>
    ipcRenderer.invoke("local-copies:compareFile", id, request, file),
  choose: (scope) => ipcRenderer.invoke("local-copies:choose", scope),
  remember: (id) => ipcRenderer.invoke("local-copies:remember", id),
  forget: (id) => ipcRenderer.invoke("local-copies:forget", id),
  list: (scope) => ipcRenderer.invoke("local-copies:list", scope),
  inspect: (id) => ipcRenderer.invoke("local-copies:inspect", id),
  files: (id) => ipcRenderer.invoke("local-copies:files", id),
  readFile: (id, path) => ipcRenderer.invoke("local-copies:readFile", id, path),
  changes: (id) => ipcRenderer.invoke("local-copies:changes", id),
  diff: (id, change, checkout) => ipcRenderer.invoke("local-copies:diff", id, change, checkout),
};

contextBridge.exposeInMainWorld("githomeDesktop", {
  localCopies,
  localCloning: {
    getDirectory: () => ipcRenderer.invoke("local-copies:getCloneDirectory"),
    chooseDirectory: () => ipcRenderer.invoke("local-copies:chooseCloneDirectory"),
    clone: (request) => ipcRenderer.invoke("local-copies:cloneRepository", request),
  } satisfies LocalCloningApi,
  platform: process.platform,
  ...(process.platform === "darwin" && {
    subscribeToSwipe: (listener: (direction: -1 | 1) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, direction: -1 | 1) => listener(direction);
      ipcRenderer.on("history:swipe", handler);
      return () => ipcRenderer.removeListener("history:swipe", handler);
    },
  }),
  notifications: {
    getState: () => ipcRenderer.invoke("notifications:state"),
    show: (message) => ipcRenderer.invoke("notifications:show", message),
    clear: () => ipcRenderer.invoke("notifications:clear"),
    takePending: () => ipcRenderer.invoke("notifications:take"),
    subscribe: (listener) => {
      const receive = () => listener();
      ipcRenderer.on("notifications:pending", receive);
      return () => ipcRenderer.removeListener("notifications:pending", receive);
    },
  } satisfies DesktopNotifications,
  systemLinks: {
    getState: () => ipcRenderer.invoke("system-links:state"),
    setEnabled: (enabled: boolean) => ipcRenderer.invoke("system-links:enable", enabled),
    syncGitlabs: (urls: string[]) => ipcRenderer.invoke("system-links:sync", urls),
    takePending: () => ipcRenderer.invoke("system-links:take"),
    subscribe: (listener: () => void) => {
      const handler = () => listener();
      ipcRenderer.on("system-links:pending", handler);
      return () => ipcRenderer.removeListener("system-links:pending", handler);
    },
  },
  updates: {
    getState: () => ipcRenderer.invoke("app-update:get-state"),
    check: () => ipcRenderer.invoke("app-update:check"),
    listRollbackVersions: () => ipcRenderer.invoke("app-update:rollback-versions"),
    downgrade: (version: string) => ipcRenderer.invoke("app-update:downgrade", version),
    download: () => ipcRenderer.invoke("app-update:download"),
    install: () => ipcRenderer.invoke("app-update:install"),
    subscribe: (listener: (state: AppUpdateState) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, state: AppUpdateState) => listener(state);
      ipcRenderer.on("app-update:state", handler);
      return () => ipcRenderer.removeListener("app-update:state", handler);
    },
  },
});

contextBridge.exposeInMainWorld("githomeAi", {
  status: () => ipcRenderer.invoke("ai:status"),
  models: () => ipcRenderer.invoke("ai:models"),
  getCleanupSettings: () => ipcRenderer.invoke("ai:cleanup-settings"),
  setCleanupSettings: (settings) => ipcRenderer.invoke("ai:cleanup-settings:set", settings),
  run: (request) => ipcRenderer.invoke("ai:run", request),
  cancel: (requestId) => ipcRenderer.invoke("ai:cancel", requestId),
  finishReviewComment: (requestId, callId, result) =>
    ipcRenderer.invoke("ai:review-comment:finish", requestId, callId, result),
  finishPipelineRead: (requestId, callId, report) =>
    ipcRenderer.invoke("ai:pipeline:finish", requestId, callId, report),
  finishDiscussionsRead: (requestId, callId, report) =>
    ipcRenderer.invoke("ai:discussions:finish", requestId, callId, report),
  subscribe: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, update: AiTurnEvent) => listener(update);
    ipcRenderer.on("ai:event", handler);
    return () => ipcRenderer.removeListener("ai:event", handler);
  },
} satisfies GitHomeAiApi);

contextBridge.exposeInMainWorld("githomeAgentProxy", {
  list: () => ipcRenderer.invoke("agent-proxy:list"),
  create: (connection, mode) => ipcRenderer.invoke("agent-proxy:create", connection, mode),
  revoke: (id) => ipcRenderer.invoke("agent-proxy:revoke", id),
  syncConnections: (connections) => ipcRenderer.invoke("agent-proxy:sync-connections", connections),
} satisfies GitHomeAgentProxyApi);
