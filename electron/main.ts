import { app, BrowserWindow, Menu, dialog, powerSaveBlocker, session, shell } from "electron";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { setupAgentProxy } from "./agent-proxy/ipc";
import { setupAi } from "./ai/ipc";
import { setupAppUpdater } from "./app-updater";
import { keepAppOrigin } from "./app-server/origin";
import { startAppServer } from "./app-server/server";
import {
  readExplicitGitHomeLink,
  readGitHomeLink,
  isSupportedGitlabLink,
} from "./system-links/arguments";
import { setupLocalCopies } from "./local-copies/ipc";
import { setupNotifications } from "./notifications/ipc";
import { setupSystemLinks } from "./system-links/ipc";
import { createLinkPlatform } from "./system-links/platform";
import { SystemLinkRouter } from "./system-links/router";
import { showOnLoad } from "./window/show-on-load";
import { parseWebUrl } from "../src/shared/lib/gitlab/links/gitlab-url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const getDistPath = () =>
  path.join(
    app.isPackaged ? app.getAppPath() : path.join(__dirname, ".."),
    "dist",
  );

const preloadPath = path.join(__dirname, "preload.cjs");

let mainWindow: BrowserWindow | null = null;
let appServer: Awaited<ReturnType<typeof startAppServer>> | null = null;
let appOrigin: string | undefined;
let creatingWindow: Promise<void> | undefined;
let linkRouter: SystemLinkRouter | undefined;
let disposeAi: (() => void) | undefined;
let disposeAgentProxy: (() => void) | undefined;

const explicitGitHomeLink = readExplicitGitHomeLink(process.argv.slice(1));
const gotSingleInstanceLock = app.requestSingleInstanceLock(
  explicitGitHomeLink === undefined ? undefined : { explicitGitHomeLink },
);
if (!gotSingleInstanceLock) {
  app.quit();
}

const resolvePageUrl = async (): Promise<string> => {
  const devServerUrl = process.env.VITE_DEV_SERVER_URL?.trim();
  if (!app.isPackaged && devServerUrl) {
    return devServerUrl;
  }

  if (!appServer) {
    appServer = await startAppServer(getDistPath(), app.getVersion());
    let blocker: number | undefined;
    appServer.scheduledPlays.onActive = () => {
      blocker = powerSaveBlocker.start("prevent-app-suspension");
    };
    appServer.scheduledPlays.onIdle = () => {
      if (blocker !== undefined) powerSaveBlocker.stop(blocker);
      blocker = undefined;
      if (appServer && process.platform !== "darwin" && !BrowserWindow.getAllWindows().length) app.quit();
    };
    keepAppOrigin(session.defaultSession, appServer.url);
  }

  return appServer.url;
};

const createWindow = async () => {
  let pageUrl: string;

  try {
    pageUrl = await resolvePageUrl();
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to start GitHome";
    console.error(message, error);
    dialog.showErrorBox("GitHome", message);
    app.quit();
    return;
  }

  appOrigin = new URL(pageUrl).origin;
  mainWindow = new BrowserWindow({
    title: "GitHome",
    icon: process.platform === "linux"
      ? path.join(app.isPackaged ? process.resourcesPath : path.join(__dirname, "..", "resources"), "icon.png")
      : undefined,
    width: 1024,
    height: 720,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  if (process.platform === "darwin") {
    const contents = mainWindow.webContents;
    mainWindow.on("swipe", (_event, direction) => {
      if (direction === "left" || direction === "right") {
        contents.send("history:swipe", direction === "right" ? -1 : 1);
      }
    });
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void (linkRouter?.openInBrowser(url) ?? shell.openExternal(url)).catch(showLinkError);
    return { action: "deny" };
  });

  try {
    await showOnLoad(mainWindow, pageUrl);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to open GitHome window";
    console.error(message, error);
    dialog.showErrorBox("GitHome", message);
    app.quit();
  }
};

function showLinkError() {
  dialog.showErrorBox(
    "GitHome",
    "Could not open this link. Check your default browser in system settings.",
  );
}

function focusWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  if (!mainWindow.isVisible()) mainWindow.show();
  mainWindow.focus();
}

function ensureWindow() {
  if (creatingWindow) return creatingWindow;
  if (mainWindow) return Promise.resolve();
  creatingWindow = createWindow().finally(() => {
    creatingWindow = undefined;
  });
  return creatingWindow;
}

type IncomingLink = { url: string; explicit?: true };

const webArgs = (argv: string[]): IncomingLink[] =>
  argv.filter((arg) => Boolean(parseWebUrl(arg))).map((url) => ({ url }));

if (gotSingleInstanceLock) {
  let startupLinks: IncomingLink[] = explicitGitHomeLink !== undefined
    ? [{ url: explicitGitHomeLink, explicit: true }]
    : process.platform === "darwin" ? [] : webArgs(process.argv.slice(1));
  let receiveLinks = (links: IncomingLink[]) => {
    startupLinks.push(...links);
  };
  let openedNormally = false;

  app.on("open-url", (event, url) => {
    event.preventDefault();
    const explicit = readGitHomeLink(url);
    if (explicit !== undefined) receiveLinks([{ url: explicit, explicit: true }]);
    else if (parseWebUrl(url)) receiveLinks([{ url }]);
  });

  app.on("open-file", (event, file) => {
    if (!/\.html?$/i.test(file) || !path.isAbsolute(file)) return;
    event.preventDefault();
    receiveLinks([{ url: pathToFileURL(file).href }]);
  });

  app.on("second-instance", (_event, argv, _cwd, data) => {
    const args = argv.slice(1);
    const forwarded = data && typeof data === "object" && "explicitGitHomeLink" in data
      ? data.explicitGitHomeLink
      : undefined;
    const explicit = typeof forwarded === "string"
      ? (isSupportedGitlabLink(forwarded) ? forwarded : "")
      : readExplicitGitHomeLink(args);
    const links = explicit === undefined ? webArgs(args) : [{ url: explicit, explicit: true } as const];
    if (links.length) receiveLinks(links);
    else {
      openedNormally = true;
      if (app.isReady()) void ensureWindow().then(focusWindow);
    }
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    if (process.platform === "win32") app.setAppUserModelId("com.js2me.githome");
    setupNotifications(
      () => mainWindow,
      () => appOrigin,
      () => ensureWindow().then(focusWindow),
    );
    if (app.isPackaged && process.platform === "win32" && !app.isDefaultProtocolClient("githome")) {
      app.setAsDefaultProtocolClient("githome");
    }
    setupAppUpdater(() => appOrigin);
    disposeAgentProxy = setupAgentProxy(() => mainWindow, () => appOrigin);
    disposeAi = setupAi(
      {
        cacheDirectory: path.join(app.getPath("userData"), "ai-workspaces"),
        cleanupSettingsFile: path.join(app.getPath("userData"), "ai-workspace-cleanup.json"),
        cleanupWorkerPath: path.join(__dirname, "ai-workspace-cleanup.js"),
      },
      () => mainWindow,
      () => appOrigin,
    );
    const router = new SystemLinkRouter(
      path.join(app.getPath("userData"), "system-links.json"),
      createLinkPlatform(app.isPackaged),
      (url) => shell.openExternal(url),
    );
    linkRouter = router;
    setupLocalCopies(path.join(app.getPath("userData"), "local-copies.json"), () => mainWindow, () => appOrigin);
    const enqueue = setupSystemLinks(router, () => mainWindow, () => appOrigin);
    const startedWithLink = startupLinks.length > 0;
    let dispatch = Promise.resolve();
    let generation = 0;
    receiveLinks = (links) => {
      const batch = ++generation;
      dispatch = dispatch.then(async () => {
        for (const { url, explicit } of links) {
          try {
            if (explicit && !url) {
              dialog.showErrorBox("GitHome", "This link does not open a GitLab project, merge request or pipeline.");
              continue;
            }

            if (explicit || await router.shouldOpenGitlabLink(url)) {
              enqueue(url);
              await ensureWindow();
              openedNormally = true;
              focusWindow();
            } else {
              await router.openInBrowser(url);
            }
          } catch {
            showLinkError();
          }
        }
        if (batch === generation && startedWithLink && !openedNormally && !mainWindow) {
          app.quit();
        }
      });
    };

    if (startedWithLink) {
      receiveLinks(startupLinks);
      startupLinks = [];
    }
    if (!startedWithLink || openedNormally) void ensureWindow();

    app.on("activate", (_event, hasVisibleWindows) => {
      if (!hasVisibleWindows) {
        void dispatch.then(() => {
          if (!startedWithLink || mainWindow || openedNormally) void ensureWindow();
        });
      }
    });
  });
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin" && !appServer?.scheduledPlays.active) {
    app.quit();
  }
});

app.on("before-quit", () => {
  disposeAgentProxy?.();
  disposeAi?.();
  const server = appServer;
  appServer = null;
  void server?.close();
});
