import { describe, expect, it, vi } from 'vitest';
import {
  AI_CLEANUP_DEFAULTS,
  AI_CLEANUP_MAX_DAYS,
  type AiCleanupPreferences,
  type AiCleanupSettings,
} from '@/shared/lib/ai/types';
import { AiWorkspaceCleanupSettings } from './ai-workspace-cleanup-settings';

const lastRunAt = Date.UTC(2026, 11, 2, 12);
const initial = { ...AI_CLEANUP_DEFAULTS, lastRunAt };

function createDesktop() {
  let settings: AiCleanupSettings = initial;
  return {
    getCleanupSettings: vi.fn(async () => settings),
    setCleanupSettings: vi.fn(async (next: AiCleanupPreferences) => {
      settings = { ...next, lastRunAt };
      return settings;
    }),
  };
}

describe('AI workspace cleanup settings', () => {
  it('loads the desktop preferences and the last cleanup time', async () => {
    const model = new AiWorkspaceCleanupSettings(createDesktop());
    expect(model.available).toBe(true);
    await model.load();
    expect(model.settings).toEqual(initial);
    expect(model.intervalDays).toBe('5');
    expect(model.maxIdleDays).toBe('7');
    expect(model.canSave).toBe(false);
  });

  it('does not display controls on a bridge missing cleanup support', async () => {
    const desktop = { getCleanupSettings: vi.fn() };
    const model = new AiWorkspaceCleanupSettings(desktop);
    await model.load();
    expect(model.available).toBe(false);
    expect(desktop.getCleanupSettings).not.toHaveBeenCalled();
  });

  it('saves interval and retention independently and rejects invalid input', async () => {
    const desktop = createDesktop();
    const model = new AiWorkspaceCleanupSettings(desktop);
    await model.load();

    for (const value of [
      '',
      '0',
      '-1',
      '1.5',
      String(AI_CLEANUP_MAX_DAYS + 1),
    ]) {
      model.setIntervalDays(value);
      expect(model.canSave).toBe(false);
      await model.saveDays();
    }
    expect(desktop.setCleanupSettings).not.toHaveBeenCalled();

    model.setIntervalDays('3');
    model.setMaxIdleDays('14');
    expect(model.canSave).toBe(true);
    await model.saveDays();
    expect(desktop.setCleanupSettings).toHaveBeenCalledWith({
      enabled: true,
      intervalDays: 3,
      maxIdleDays: 14,
    });
    expect(model.settings).toEqual({
      enabled: true,
      intervalDays: 3,
      maxIdleDays: 14,
      lastRunAt,
    });
    expect(model.canSave).toBe(false);
    expect(new AiWorkspaceCleanupSettings(desktop).available).toBe(true);
  });

  it('toggles cleanup without applying unfinished edits', async () => {
    const desktop = createDesktop();
    const model = new AiWorkspaceCleanupSettings(desktop);
    await model.load();
    model.setIntervalDays('9');
    await model.setEnabled(false);
    expect(desktop.setCleanupSettings).toHaveBeenLastCalledWith({
      enabled: false,
      intervalDays: 5,
      maxIdleDays: 7,
    });
    expect(model.settings?.enabled).toBe(false);
    expect(model.intervalDays).toBe('9');
    expect(model.canSave).toBe(true);
  });

  it('preserves the previous state after failures and allows retry', async () => {
    const desktop = createDesktop();
    desktop.getCleanupSettings.mockRejectedValueOnce(new Error('IPC load'));
    desktop.setCleanupSettings.mockRejectedValueOnce(new Error('IPC save'));
    const model = new AiWorkspaceCleanupSettings(desktop);
    await model.load();
    expect(model.error).toBe('load');
    await model.load();
    expect(model.error).toBeUndefined();

    await model.setEnabled(false);
    expect(model.error).toBe('save');
    expect(model.settings?.enabled).toBe(true);
    expect(model.saving).toBe(false);

    await model.setEnabled(false);
    expect(model.error).toBeUndefined();
    expect(model.settings?.enabled).toBe(false);
  });
});
