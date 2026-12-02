import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import {
  AI_CLEANUP_DEFAULTS,
  AI_CLEANUP_MAX_DAYS,
  type AiCleanupPreferences,
  type AiCleanupSettings,
} from "../../../src/shared/lib/ai/types";

const dayMs = 24 * 60 * 60 * 1000;
const maximumTimeoutMs = 2 ** 31 - 1;
const retryDelayMs = 60 * 60 * 1000;
const nextBatchDelayMs = 30 * 1000;

export interface WorkspaceCleanupRunResult {
  removed: number;
  failed: number;
  hasMore: boolean;
}

function readPreferences(input: unknown): AiCleanupPreferences {
  const value = input as Partial<AiCleanupPreferences> | null;
  const isDays = (days: unknown): days is number =>
    typeof days === "number" && Number.isInteger(days) &&
    days >= 1 && days <= AI_CLEANUP_MAX_DAYS;
  if (
    !value ||
    typeof value.enabled !== "boolean" ||
    !isDays(value.intervalDays) ||
    !isDays(value.maxIdleDays)
  ) {
    throw new Error("Invalid AI workspace cleanup settings");
  }
  return {
    enabled: value.enabled,
    intervalDays: value.intervalDays,
    maxIdleDays: value.maxIdleDays,
  };
}

async function readSettings(settingsFile: string): Promise<AiCleanupSettings> {
  try {
    const stored = JSON.parse(await readFile(settingsFile, "utf8")) as AiCleanupSettings;
    const preferences = readPreferences(stored);
    const { lastRunAt } = stored;
    return typeof lastRunAt === "number" && Number.isSafeInteger(lastRunAt) && lastRunAt >= 0
      ? { ...preferences, lastRunAt: Math.min(lastRunAt, Date.now()) }
      : preferences;
  } catch {
    return { ...AI_CLEANUP_DEFAULTS };
  }
}

async function saveSettings(settingsFile: string, settings: AiCleanupSettings) {
  await mkdir(dirname(settingsFile), { recursive: true, mode: 0o700 });
  const temporary = `${settingsFile}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, JSON.stringify(settings), { flag: "wx", mode: 0o600 });
    await rename(temporary, settingsFile);
  } finally {
    await unlink(temporary).catch(() => undefined);
  }
}

export class WorkspaceCleanupScheduler {
  private settings: AiCleanupSettings = { ...AI_CLEANUP_DEFAULTS };
  private readonly ready: Promise<void>;
  private mutations = Promise.resolve();
  private timer?: ReturnType<typeof setTimeout>;
  private deferredUntil?: number;
  private active?: AbortController;
  private disposed = false;

  constructor(
    private readonly settingsFile: string,
    private readonly run: (expiresBefore: number, signal: AbortSignal) => Promise<WorkspaceCleanupRunResult>,
  ) {
    this.ready = readSettings(settingsFile).then((settings) => {
      this.settings = settings;
      this.schedule();
    });
  }

  async getSettings(): Promise<AiCleanupSettings> {
    await this.ready;
    await this.mutations;
    return { ...this.settings };
  }

  async setSettings(input: unknown): Promise<AiCleanupSettings> {
    const preferences = readPreferences(input);
    await this.ready;
    return this.change(async () => {
      if (this.disposed) throw new Error("Workspace cleanup scheduler is closed");
      const next = { ...this.settings, ...preferences };
      await saveSettings(this.settingsFile, next);
      this.settings = next;
      this.deferredUntil = undefined;
      this.schedule();
      return { ...next };
    });
  }

  refresh() {
    void this.ready.then(() => this.schedule());
  }

  dispose() {
    this.disposed = true;
    clearTimeout(this.timer);
    this.timer = undefined;
    this.active?.abort();
  }

  private change<T>(action: () => Promise<T>): Promise<T> {
    const mutation = this.mutations.then(action);
    this.mutations = mutation.then(() => undefined, () => undefined);
    return mutation;
  }

  private schedule() {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (this.disposed || !this.settings.enabled || this.active) return;
    const now = Date.now();
    const dueAt = this.deferredUntil ??
      (this.settings.lastRunAt === undefined
        ? now
        : this.settings.lastRunAt + this.settings.intervalDays * dayMs);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      if (this.disposed || !this.settings.enabled || this.active) return;
      if (Date.now() < dueAt) this.schedule();
      else void this.runDue();
    }, Math.min(maximumTimeoutMs, Math.max(0, dueAt - now)));
    this.timer.unref();
  }

  private async runDue() {
    const controller = new AbortController();
    this.active = controller;
    this.deferredUntil = undefined;
    try {
      const result = await this.run(Date.now() - this.settings.maxIdleDays * dayMs, controller.signal);
      if (controller.signal.aborted) return;
      if (result.hasMore && result.removed > 0) {
        this.deferredUntil = Date.now() + nextBatchDelayMs;
      } else if (result.failed > 0 && result.removed === 0) {
        this.deferredUntil = Date.now() + retryDelayMs;
      } else {
        const lastRunAt = Date.now();
        await this.change(async () => {
          if (controller.signal.aborted) return;
          this.settings = { ...this.settings, lastRunAt };
          // Keep the schedule even if persisting the timestamp fails.
          await saveSettings(this.settingsFile, this.settings).catch(() => undefined);
        });
      }
    } catch {
      if (!controller.signal.aborted) this.deferredUntil = Date.now() + retryDelayMs;
    } finally {
      this.active = undefined;
      this.schedule();
    }
  }
}
