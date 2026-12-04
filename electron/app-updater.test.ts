import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const events = new Map<string, (...args: any[]) => any>();
  return {
    handlers: new Map<string, (...args: any[]) => any>(),
    events,
    app: { isPackaged: true, getVersion: () => "0.1.10" },
    send: vi.fn(),
    updater: {
      on: (name: string, handler: (...args: any[]) => any) => events.set(name, handler),
      checkForUpdates: vi.fn(),
      downloadUpdate: vi.fn(),
      quitAndInstall: vi.fn(),
      setFeedURL: vi.fn(),
      allowDowngrade: false,
      disableDifferentialDownload: false,
    },
  };
});
const appOrigin = "http://127.0.0.1:1420";
const appFrame = { url: `${appOrigin}/` };
vi.mock("electron", () => ({
  app: mocks.app,
  BrowserWindow: { getAllWindows: () => [{ webContents: { send: mocks.send, getURL: () => appFrame.url } }] },
  ipcMain: { handle: (name: string, handler: (...args: any[]) => any) => mocks.handlers.set(name, handler) },
}));
vi.mock("electron-updater", () => ({ default: {
  autoUpdater: mocks.updater,
} }));
import { setupAppUpdater } from "./app-updater";

const invoke = (name: string) => mocks.handlers.get(`app-update:${name}`)!({
  sender: { mainFrame: appFrame },
  senderFrame: appFrame,
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("APPIMAGE", "");
  mocks.app.isPackaged = true;
  setupAppUpdater(() => appOrigin);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const release = (tag_name: string, overrides = {}) => ({
  tag_name,
  draft: false,
  prerelease: false,
  ...overrides,
});

const mockReleases = (...pages: ReturnType<typeof release>[][]) => {
  const fetch = vi.fn();
  for (const [index, releases] of pages.entries()) {
    fetch.mockResolvedValueOnce(Response.json(releases, {
      headers: index < pages.length - 1 ? { Link: '<next>; rel="next"' } : {},
    }));
  }
  vi.stubGlobal("fetch", fetch);
  return fetch;
};

it("checks, downloads and installs in separate user-triggered steps", async () => {
  invoke("install");
  expect(mocks.updater.quitAndInstall).not.toHaveBeenCalled();

  mocks.updater.checkForUpdates.mockResolvedValue({ isUpdateAvailable: true, updateInfo: { version: "0.1.11" } });
  await invoke("check");
  expect(invoke("get-state")).toMatchObject({ status: "available", nextVersion: "0.1.11" });
  expect(mocks.updater.downloadUpdate).not.toHaveBeenCalled();

  await invoke("download");
  expect(mocks.updater.downloadUpdate).toHaveBeenCalledOnce();
  mocks.events.get("download-progress")!({ percent: 43.6 });
  expect(invoke("get-state")).toMatchObject({ status: "downloading", progress: 44 });
  mocks.events.get("update-downloaded")!({ version: "0.1.11" });
  expect(invoke("get-state")).toMatchObject({ status: "ready", nextVersion: "0.1.11" });

  await invoke("check");
  expect(mocks.updater.checkForUpdates).toHaveBeenCalledOnce();
  invoke("install");
  invoke("install");
  expect(invoke("get-state").status).toBe("installing");
  expect(mocks.updater.quitAndInstall).toHaveBeenCalledExactlyOnceWith(false, true);
});

it("reports no available update without downloading", async () => {
  mocks.updater.checkForUpdates.mockResolvedValue({ isUpdateAvailable: false });
  await invoke("check");
  expect(invoke("get-state").status).toBe("current");
  expect(mocks.updater.downloadUpdate).not.toHaveBeenCalled();
});

it("allows retry after a failed check", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    mocks.updater.checkForUpdates.mockRejectedValueOnce(new Error("offline"));
    await invoke("check");
    expect(invoke("get-state").status).toBe("error");
    mocks.updater.checkForUpdates.mockResolvedValueOnce({ isUpdateAvailable: false });
    await invoke("check");
    expect(invoke("get-state").status).toBe("current");
  } finally {
    log.mockRestore();
  }
});

it("does not check or install updates in development", async () => {
  mocks.app.isPackaged = false;
  await invoke("check");
  expect(invoke("get-state").status).toBe("manual");
  expect(mocks.updater.checkForUpdates).not.toHaveBeenCalled();
});

it("allows a manual install when the desktop package does not support auto-update", async () => {
  mocks.updater.checkForUpdates.mockResolvedValue(null);
  await invoke("check");
  expect(invoke("get-state").status).toBe("manual");
});

it("prepares the nearest older stable version and installs only when requested", async () => {
  const fetch = mockReleases(
    [release("v0.1.11"), release("v0.1.10"), release("v0.1.7"), release("v0.1.9", { draft: true })],
    [release("v0.1.9-rc.1"), release("v0.1.9", { prerelease: true }), release("v0.1.8"), release("v0.1.2")],
  );
  mocks.updater.checkForUpdates.mockImplementation(async () => {
    expect(mocks.updater.allowDowngrade).toBe(true);
    return { isUpdateAvailable: true, updateInfo: { version: "0.1.8" } };
  });
  await invoke("downgrade");
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(mocks.updater.setFeedURL).toHaveBeenNthCalledWith(
    1, "https://github.com/js2me/githome/releases/download/v0.1.8/",
  );
  expect(mocks.updater.setFeedURL).toHaveBeenNthCalledWith(
    2, { provider: "github", owner: "js2me", repo: "githome" },
  );
  expect(mocks.updater.allowDowngrade).toBe(false);
  expect(invoke("get-state")).toMatchObject({ status: "available", nextVersion: "0.1.8", isDowngrade: true });
  expect(mocks.updater.downloadUpdate).not.toHaveBeenCalled();

  mocks.updater.downloadUpdate.mockImplementation(async () => {
    expect(mocks.updater.disableDifferentialDownload).toBe(true);
    mocks.events.get("update-downloaded")!({ version: "0.1.8" });
  });
  await invoke("download");
  expect(mocks.updater.disableDifferentialDownload).toBe(false);
  expect(invoke("get-state")).toMatchObject({ status: "ready", nextVersion: "0.1.8", isDowngrade: true });
  expect(mocks.updater.quitAndInstall).not.toHaveBeenCalled();
  invoke("install");
  expect(mocks.updater.quitAndInstall).toHaveBeenCalledExactlyOnceWith(false, true);
});

it("does not prepare a downgrade when no older stable release exists", async () => {
  mockReleases([release("v0.1.10"), release("v0.2.0")]);
  await invoke("downgrade");
  expect(invoke("get-state")).toMatchObject({ status: "manual", messageKey: "updates.noPreviousRelease" });
  expect(mocks.updater.checkForUpdates).not.toHaveBeenCalled();
});

it("does not offer a target if the manifest version does not match the selected release", async () => {
  mockReleases([release("v0.1.9")]);
  mocks.updater.checkForUpdates.mockResolvedValue({ isUpdateAvailable: true, updateInfo: { version: "0.1.8" } });
  await invoke("downgrade");
  expect(invoke("get-state")).toMatchObject({ status: "manual", messageKey: "updates.noPreviousRelease" });
  await invoke("download");
  expect(mocks.updater.downloadUpdate).not.toHaveBeenCalled();
});

it("restores normal checks after a failed downgrade check", async () => {
  mockReleases([release("v0.1.9")]);
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    mocks.updater.checkForUpdates.mockRejectedValueOnce(new Error("offline"));
    await invoke("downgrade");
    expect(invoke("get-state")).toMatchObject({ status: "error", messageKey: "updates.downgradeFetchFailed" });
    expect(mocks.updater.allowDowngrade).toBe(false);
    expect(mocks.updater.setFeedURL).toHaveBeenLastCalledWith({ provider: "github", owner: "js2me", repo: "githome" });
    mocks.updater.checkForUpdates.mockResolvedValueOnce({ isUpdateAvailable: false });
    await invoke("check");
    expect(invoke("get-state")).toMatchObject({ status: "current" });
  } finally {
    log.mockRestore();
  }
});

it("rejects update commands from other origins or subframes", () => {
  const externalFrame = { url: "https://example.com" };
  for (const command of ["check", "downgrade"]) {
    const handle = mocks.handlers.get(`app-update:${command}`)!;
    expect(() => handle({ sender: { mainFrame: externalFrame }, senderFrame: externalFrame })).toThrow();
    expect(() => handle({ sender: { mainFrame: appFrame }, senderFrame: { url: appFrame.url } })).toThrow();
  }
  expect(mocks.updater.checkForUpdates).not.toHaveBeenCalled();
});
