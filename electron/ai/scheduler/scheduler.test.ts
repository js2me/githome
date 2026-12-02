import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AI_CLEANUP_DEFAULTS,
  type AiCleanupSettings,
} from "../../../src/shared/lib/ai/types";
import { WorkspaceCleanupScheduler, type WorkspaceCleanupRunResult } from "./index";

const dayMs = 24 * 60 * 60 * 1000;
const now = Date.UTC(2026, 10, 30, 12);
const emptyResult = { removed: 0, failed: 0, hasMore: false };

let directory: string;
let settingsFile: string;
let schedulers: WorkspaceCleanupScheduler[];

function start(
  run: (expiresBefore: number, signal: AbortSignal) => Promise<WorkspaceCleanupRunResult>,
) {
  const scheduler = new WorkspaceCleanupScheduler(settingsFile, run);
  schedulers.push(scheduler);
  return scheduler;
}

function seed(settings: AiCleanupSettings) {
  return writeFile(settingsFile, JSON.stringify(settings));
}

async function persisted(): Promise<AiCleanupSettings> {
  return JSON.parse(await readFile(settingsFile, "utf8")) as AiCleanupSettings;
}

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "githome-cleanup-scheduler-"));
  settingsFile = join(directory, "settings.json");
  schedulers = [];
  vi.useFakeTimers();
  vi.setSystemTime(now);
});

afterEach(async () => {
  for (const scheduler of schedulers) scheduler.dispose();
  await Promise.all(schedulers.map((scheduler) => scheduler.getSettings()));
  vi.useRealTimers();
  await rm(directory, { recursive: true, force: true });
});

describe("AI workspace cleanup scheduling", () => {
  it("runs on first launch, records last run, and waits five days before the next run", async () => {
    const run = vi.fn().mockResolvedValue(emptyResult);
    const scheduler = start(run);
    expect(await scheduler.getSettings()).toEqual(AI_CLEANUP_DEFAULTS);

    await vi.advanceTimersByTimeAsync(0);
    expect(await scheduler.getSettings()).toEqual({ ...AI_CLEANUP_DEFAULTS, lastRunAt: now });
    expect(await persisted()).toMatchObject({ lastRunAt: now });
    expect(run).toHaveBeenCalledWith(now - 7 * dayMs, expect.any(AbortSignal));

    await vi.advanceTimersByTimeAsync(5 * dayMs - 1);
    expect(run).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("runs a missed cleanup on next launch", async () => {
    await seed({ ...AI_CLEANUP_DEFAULTS, lastRunAt: now - 6 * dayMs });
    const run = vi.fn().mockResolvedValue(emptyResult);
    const scheduler = start(run);
    await scheduler.getSettings();

    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledOnce();
    expect(await scheduler.getSettings()).toMatchObject({ lastRunAt: now });
  });

  it("checks the wall-clock deadline after the computer resumes from sleep", async () => {
    await seed({ ...AI_CLEANUP_DEFAULTS, lastRunAt: now });
    const run = vi.fn().mockResolvedValue(emptyResult);
    const scheduler = start(run);
    await scheduler.getSettings();
    vi.setSystemTime(now + 6 * dayMs);

    scheduler.refresh();
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledOnce();
    expect(await scheduler.getSettings()).toMatchObject({ lastRunAt: now + 6 * dayMs });
  });

  it("does not start early when reopened, even for an interval longer than a Node timer", async () => {
    await seed({ ...AI_CLEANUP_DEFAULTS, intervalDays: 365, lastRunAt: now });
    const run = vi.fn().mockResolvedValue(emptyResult);
    await start(run).getSettings();

    await vi.advanceTimersByTimeAsync(365 * dayMs - 1);
    expect(run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenCalledOnce();
  });

  it("persists preferences and does not schedule while disabled", async () => {
    const run = vi.fn().mockResolvedValue(emptyResult);
    const preferences = { enabled: false, intervalDays: 3, maxIdleDays: 10 };
    const scheduler = start(run);
    expect(await scheduler.setSettings(preferences)).toEqual(preferences);
    scheduler.dispose();
    const reopened = start(run);
    expect(await reopened.getSettings()).toEqual(preferences);

    await vi.advanceTimersByTimeAsync(20 * dayMs);
    expect(run).not.toHaveBeenCalled();
  });

  it("honors a changed interval and validates user settings at the boundary", async () => {
    const original = { ...AI_CLEANUP_DEFAULTS, lastRunAt: now - 3 * dayMs };
    await seed(original);
    const run = vi.fn().mockResolvedValue(emptyResult);
    const scheduler = start(run);
    await expect(scheduler.setSettings({ ...original, maxIdleDays: 0 })).rejects.toThrow();
    await expect(scheduler.setSettings({ ...original, intervalDays: 1.5 })).rejects.toThrow();
    await expect(scheduler.setSettings({ ...original, intervalDays: 366 })).rejects.toThrow();
    expect(await scheduler.getSettings()).toEqual(original);

    await scheduler.setSettings({ ...original, intervalDays: 2, maxIdleDays: 9, lastRunAt: 0 });
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledWith(now - 9 * dayMs, expect.any(AbortSignal));
    expect(await scheduler.getSettings()).toMatchObject({ lastRunAt: now });
    expect(await persisted()).toMatchObject({ lastRunAt: now });
  });

  it("does not start an overlapping batch when preferences change during cleanup", async () => {
    let finish!: () => void;
    const run = vi.fn(() => new Promise<WorkspaceCleanupRunResult>((resolve) => {
      finish = () => resolve(emptyResult);
    }));
    const scheduler = start(run);
    await scheduler.getSettings();
    await vi.advanceTimersByTimeAsync(0);

    await scheduler.setSettings({ ...AI_CLEANUP_DEFAULTS, intervalDays: 1 });
    await vi.advanceTimersByTimeAsync(3 * dayMs);
    expect(run).toHaveBeenCalledOnce();
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(await scheduler.getSettings()).toMatchObject({
      intervalDays: 1,
      lastRunAt: now + 3 * dayMs,
    });
  });

  it("retries a failure and drains additional batches only while making progress", async () => {
    const run = vi.fn()
      .mockRejectedValueOnce(new Error("Utility process crashed"))
      .mockResolvedValueOnce({ removed: 16, failed: 0, hasMore: true })
      .mockResolvedValueOnce({ removed: 0, failed: 16, hasMore: true })
      .mockResolvedValue(emptyResult);
    const scheduler = start(run);
    await scheduler.getSettings();

    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(3_600_000 - 1);
    expect(run).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenCalledTimes(2);
    expect((await scheduler.getSettings()).lastRunAt).toBeUndefined();

    await vi.advanceTimersByTimeAsync(30_000);
    expect(run).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(3_600_000 - 1);
    expect(run).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenCalledTimes(4);
    expect(await scheduler.getSettings()).toMatchObject({ lastRunAt: now + 7_230_000 });
  });

  it("aborts the utility process callback when GitHome closes", async () => {
    let signal: AbortSignal | undefined;
    const run = vi.fn((_cutoff: number, active: AbortSignal) => {
      signal = active;
      return new Promise<WorkspaceCleanupRunResult>((resolve) => {
        active.addEventListener("abort", () => resolve(emptyResult), { once: true });
      });
    });
    const scheduler = start(run);
    await scheduler.getSettings();
    await vi.advanceTimersByTimeAsync(0);

    scheduler.dispose();
    expect(signal?.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(10 * dayMs);
    expect(run).toHaveBeenCalledOnce();
    expect((await scheduler.getSettings()).lastRunAt).toBeUndefined();
  });
});
