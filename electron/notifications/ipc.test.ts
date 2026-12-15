import type { EventEmitter } from "node:events";
import type { BrowserWindow } from "electron";
import { beforeEach, expect, it, vi } from "vitest";
import { setupNotifications } from "./ipc";

const mock = vi.hoisted(() => ({
  handle: vi.fn(),
  supported: true,
  failed: false,
  displayed: [] as EventEmitter[],
}));
vi.mock("electron", async () => {
  const { EventEmitter } = await import("node:events");
  return {
    ipcMain: { handle: mock.handle },
    Notification: class extends EventEmitter {
      static isSupported() {
        return mock.supported;
      }
      show() {
        mock.displayed.push(this);
        this.emit(mock.failed ? "failed" : "show");
      }
      close() {
        this.emit("close");
      }
    },
  };
});

const origin = "http://127.0.0.1:14200";
const target = { connectionId: "a", revision: "rev", projectId: 42, pipelineId: 22, jobId: 17 };
const message = { title: "tools/app #22", body: "Passed · deploy", target };
const frame = { url: origin + "/repository/42/settings" };
const sender = { mainFrame: frame, isDestroyed: () => false, getURL: () => frame.url, send: vi.fn() };
const activate = vi.fn(async () => {});

function call(name: string, value?: unknown, senderFrame = frame, contents: unknown = sender) {
  const [, handle] = mock.handle.mock.calls.find(([channel]) => channel === "notifications:" + name)!;
  return handle({ sender: contents, senderFrame }, value);
}

beforeEach(() => {
  vi.clearAllMocks();
  mock.displayed = [];
  mock.supported = true;
  mock.failed = false;
  frame.url = origin + "/repository/42/settings";
  setupNotifications(
    () => ({ webContents: sender }) as unknown as BrowserWindow,
    () => origin,
    activate,
  );
});

it("only accepts the main app frame and validated internal targets", () => {
  expect(() => call("state", null, { ...frame })).toThrow();
  expect(() => call("show", message, frame, {})).toThrow();
  for (const url of [
    "https://other.example/",
    origin + "/git-proxy/git.example/",
    origin + "/forge-proxy/github/",
  ]) {
    frame.url = url;
    expect(() => call("show", message)).toThrow();
  }
  frame.url = origin;
  for (const input of [
    null,
    { ...message, title: "" },
    { ...message, body: "x".repeat(281) },
    { ...message, target: { ...target, iid: 2 } },
    { ...message, target: { ...target, jobId: -17 } },
    { ...message, target: { ...target, url: "https://other.example" } },
  ]) {
    expect(() => call("show", input)).toThrow();
  }
  expect(mock.displayed).toHaveLength(0);
});

it("activates GitHome and delivers exactly one click per notification", async () => {
  expect(call("state")).toEqual({ permission: "available" });
  await call("show", message);
  mock.displayed[0].emit("click");
  mock.displayed[0].emit("click");
  await Promise.resolve();
  expect(activate).toHaveBeenCalledOnce();
  expect(sender.send).toHaveBeenCalledWith("notifications:pending");
  expect(call("take")).toEqual([target]);
  expect(call("take")).toEqual([]);
  await call("show", { title: "GitHome", body: "Test" });
  mock.displayed[1].emit("click");
  expect(call("take")).toEqual([]);
});

it("clears active alerts and ignores queued and delayed clicks after disabling", async () => {
  await call("show", message);
  await call("show", message);
  const closed = vi.fn();
  mock.displayed[1].on("close", closed);
  mock.displayed[0].emit("click");
  call("clear");
  mock.displayed[1].emit("click");
  await Promise.resolve();
  expect(closed).toHaveBeenCalledOnce();
  expect(sender.send).not.toHaveBeenCalled();
  expect(call("take")).toEqual([]);
});

it("reports unsupported platforms and native delivery failures", async () => {
  mock.supported = false;
  expect(call("state")).toEqual({ permission: "unsupported" });
  expect(() => call("show", message)).toThrow();
  mock.supported = true;
  mock.failed = true;
  await expect(call("show", message)).rejects.toThrow("delivery failed");
});
