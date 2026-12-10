import { afterEach, beforeEach, expect, it, vi } from 'vitest';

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

it('defaults to VS Code and persists a valid selection', async () => {
  const { getDiffEngine, setDiffEngine } = await import('./preference');
  expect(getDiffEngine()).toBe('vscode');
  setDiffEngine('syntax');
  setDiffEngine('unsupported');
  expect(getDiffEngine()).toBe('syntax');

  vi.resetModules();
  expect((await import('./preference')).getDiffEngine()).toBe('syntax');
});

it('falls back to VS Code for unsupported persisted settings', async () => {
  localStorage.setItem('githome:diff-engine', 'unsupported');
  expect((await import('./preference')).getDiffEngine()).toBe('vscode');
});
