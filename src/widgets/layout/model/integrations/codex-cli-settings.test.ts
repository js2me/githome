import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CodexCliSettings } from './codex-cli-settings';

beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
});

afterEach(() => vi.unstubAllGlobals());

describe('Codex CLI settings', () => {
  it('stores the opt-in preference and detects the installed CLI', async () => {
    const result = {
      installed: true,
      loggedIn: true,
      version: '0.170.0',
    };
    const status = vi.fn(async () => result);
    const model = new CodexCliSettings({ status });
    expect(model.enabled).toBe(false);

    model.setEnabled(true);
    expect(new CodexCliSettings().enabled).toBe(true);

    await model.check();
    expect(status).toHaveBeenCalledWith();
    expect(model.status).toEqual(result);
  });

  it('does not start a second check while the first is pending', async () => {
    let finish = () => {};
    const status = vi
      .fn<() => Promise<{ installed: boolean; loggedIn: boolean }>>()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = () => resolve({ installed: true, loggedIn: true });
          }),
      );
    const model = new CodexCliSettings({ status });
    const before = model.check();
    expect(model.checking).toBe(true);

    await model.check();
    expect(status).toHaveBeenCalledTimes(1);
    finish();
    await before;

    expect(model.status?.loggedIn).toBe(true);
    expect(model.checking).toBe(false);
  });

  it('reports a failed probe and allows a retry', async () => {
    const status = vi
      .fn<() => Promise<{ installed: boolean; loggedIn: boolean }>>()
      .mockRejectedValueOnce(new Error('IPC unavailable'))
      .mockResolvedValueOnce({ installed: true, loggedIn: true });
    const model = new CodexCliSettings({ status });
    await model.check();
    expect(model.failed).toBe(true);
    expect(model.checking).toBe(false);
    await model.check();
    expect(model.failed).toBe(false);
    expect(model.status?.loggedIn).toBe(true);
  });
});
