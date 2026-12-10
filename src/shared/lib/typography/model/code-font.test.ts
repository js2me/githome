import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const storageKey = 'githome:code-font-family';

beforeEach(() => {
  vi.resetModules();
  const values = new Map<string, string>();
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
});

afterEach(() => vi.unstubAllGlobals());

it('defaults to JetBrains Mono and rejects unsupported font IDs', async () => {
  localStorage.setItem(storageKey, 'unknown-font');
  const { getCodeFont, setCodeFont } = await import('./code-font');

  expect(getCodeFont().id).toBe('jetbrains-mono');
  setCodeFont('fira-code');
  setCodeFont('another-unknown-font');
  expect(getCodeFont().id).toBe('fira-code');

  vi.resetModules();
  const reopened = await import('./code-font');
  expect(reopened.getCodeFont().id).toBe('fira-code');
});

it('updates the root code font and invalidates measurements after loading', async () => {
  const { codeFonts, setCodeFont } = await import('./code-font');
  const { connectTypography, fontMetricsRevision } = await import(
    './font-metrics'
  );
  const setProperty = vi.fn();
  const fonts = new EventTarget();
  const disconnect = connectTypography({
    documentElement: { style: { setProperty } },
    fonts,
  } as unknown as Document);

  for (const { id, family } of codeFonts) {
    setCodeFont(id);
    expect(setProperty).toHaveBeenLastCalledWith(
      '--code-font-family',
      `"${family}"`,
    );
  }

  const revision = fontMetricsRevision.get();
  fonts.dispatchEvent(new Event('loadingdone'));
  expect(fontMetricsRevision.get()).toBe(revision + 1);

  disconnect();
  setCodeFont('jetbrains-mono');
  fonts.dispatchEvent(new Event('loadingdone'));
  expect(fontMetricsRevision.get()).toBe(revision + 1);
});
