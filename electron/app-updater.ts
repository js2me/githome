import { app, BrowserWindow, ipcMain, type IpcMainInvokeEvent } from "electron";
import updater from "electron-updater";
import type { AppUpdateState } from "../src/shared/lib/app-update/types";
import { githubFeed, listRollbackReleases } from "./app-update/rollback-releases";

export function setupAppUpdater(getAppOrigin: () => string | undefined) {
  const autoUpdater = process.platform === "linux" && process.env.APPIMAGE
    ? new updater.AppImageUpdater()
    : updater.autoUpdater;
  const version = app.getVersion();
  const canDowngrade = app.isPackaged;
  const manifest = process.platform === "linux"
    ? `latest-linux${process.arch === "x64" ? "" : `-${process.arch}`}.yml`
    : process.platform === "darwin" ? "latest-mac.yml" : "latest.yml";
  let rollbackFeeds = new Map<string, string>();
  let state: AppUpdateState = { status: "idle", version, canDowngrade };

  const isAppUrl = (url: string) =>
    URL.canParse(url) && new URL(url).origin === getAppOrigin();

  const handle = <T>(name: string, callback: (argument: unknown) => T) => {
    ipcMain.handle(`app-update:${name}`, (event: IpcMainInvokeEvent, argument: unknown) => {
      const frame = event.senderFrame;
      if (!frame || frame !== event.sender.mainFrame || !isAppUrl(frame.url)) {
        throw new Error("App updates are only available in the GitHome window.");
      }
      return callback(argument);
    });
  };

  const setState = (update: Omit<AppUpdateState, "version" | "canDowngrade">) => {
    state = { ...update, version, canDowngrade };
    for (const window of BrowserWindow.getAllWindows()) {
      if (isAppUrl(window.webContents.getURL())) {
        window.webContents.send("app-update:state", state);
      }
    }
  };

  const fail = (error: unknown) => {
    if (state.status === "error") return;
    console.error("App update failed", error);
    setState({
      status: "error",
      messageKey: state.status === "installing"
        ? "updates.desktopInstallFailed"
        : state.isDowngrade
          ? "updates.downgradeFetchFailed"
          : "updates.desktopFetchFailed",
    });
  };

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.disableWebInstaller = true;
  autoUpdater.allowDowngrade = false;
  autoUpdater.on("error", (error) => {
    if (state.status === "installing" || state.status === "ready") fail(error);
  });
  autoUpdater.on("download-progress", ({ percent }) => {
    if (state.status === "downloading") {
      setState({ ...state, progress: Math.min(100, Math.round(percent)) });
    }
  });
  autoUpdater.on("update-downloaded", ({ version }) => {
    if (state.status === "downloading") {
      setState({ status: "ready", nextVersion: version, isDowngrade: state.isDowngrade });
    }
  });

  const checkFeed = async (feedUrl?: string) => {
    if (!feedUrl) return autoUpdater.checkForUpdates();

    autoUpdater.setFeedURL(feedUrl);
    autoUpdater.allowDowngrade = true;
    try {
      return await autoUpdater.checkForUpdates();
    } finally {
      // The updater retains the checked provider for the download.
      autoUpdater.allowDowngrade = false;
      autoUpdater.setFeedURL(githubFeed);
    }
  };

  const check = async (target?: { version: string; feedUrl: string }) => {
    if (["checking", "downloading", "ready", "installing"].includes(state.status)) return;
    if (!app.isPackaged) {
      setState({ status: "manual", messageKey: "updates.desktopPackagedOnly" });
      return;
    }

    const isDowngrade = target !== undefined;
    setState({ status: "checking", isDowngrade });
    try {
      const result = await checkFeed(target?.feedUrl);

      if (target && (!result?.isUpdateAvailable || result.updateInfo.version !== target.version)) {
        setState({ status: "manual", messageKey: "updates.noPreviousRelease" });
        return;
      }
      if (result?.isUpdateAvailable) {
        setState({ status: "available", nextVersion: result.updateInfo.version, isDowngrade });
      } else if (result) {
        setState({ status: "current" });
      } else {
        setState({ status: "manual", messageKey: "updates.desktopManualRelease" });
      }
    } catch (error) {
      fail(error);
    }
  };

  handle("get-state", () => state);
  handle("check", () => check());
  handle("rollback-versions", async () => {
    if (!app.isPackaged) return [];
    const releases = await listRollbackReleases(version, manifest);
    rollbackFeeds = new Map(releases.map(({ version, feedUrl }) => [version, feedUrl]));
    return [...rollbackFeeds.keys()];
  });
  handle("downgrade", (target) => {
    const feedUrl = typeof target === "string" ? rollbackFeeds.get(target) : undefined;
    if (typeof target !== "string" || !feedUrl) throw new Error("Unavailable rollback version.");
    return check({ version: target, feedUrl });
  });

  handle("download", async () => {
    if (state.status !== "available") return;
    const { nextVersion, isDowngrade } = state;
    setState({ status: "downloading", nextVersion, isDowngrade, progress: 0 });
    const differentialDisabled = autoUpdater.disableDifferentialDownload;
    try {
      if (isDowngrade) autoUpdater.disableDifferentialDownload = true;
      await autoUpdater.downloadUpdate();
    } catch (error) {
      fail(error);
    } finally {
      autoUpdater.disableDifferentialDownload = differentialDisabled;
    }
  });

  handle("install", () => {
    if (state.status !== "ready") return;
    setState({ status: "installing", nextVersion: state.nextVersion, isDowngrade: state.isDowngrade });
    try {
      autoUpdater.quitAndInstall(false, true);
    } catch (error) {
      fail(error);
    }
  });
}
