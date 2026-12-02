import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getCodexSelection,
  setCodexSelection,
} from '@/shared/lib/ai/preferences';
import type { CodexModel } from '@/shared/lib/ai/types';
import { CodexCliSettings } from './codex-cli-settings';

const catalogue: CodexModel[] = [
  {
    id: 'codex-main',
    label: 'Main model',
    reasoningEfforts: ['medium', 'high', 'ultra'],
    isDefault: true,
  },
  {
    id: 'codex-fast',
    label: 'Fast model',
    reasoningEfforts: ['minimal', 'medium'],
  },
];

const installed = { installed: true, loggedIn: true, version: '0.170.0' };
const noModels = async () => [];

beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
  setCodexSelection('discuss', {});
  setCodexSelection('search', {});
});

afterEach(() => vi.unstubAllGlobals());

describe('Codex CLI settings', () => {
  it('defaults, saves, and allows clearing the system prompt', () => {
    const model = new CodexCliSettings();
    expect(model.systemPrompt).toBe('Answer more simply and concisely');
    model.setSystemPrompt('Use one paragraph.\nInclude the file path.');
    expect(new CodexCliSettings().systemPrompt).toBe(
      'Use one paragraph.\nInclude the file path.',
    );
    model.setSystemPrompt('');
    expect(new CodexCliSettings().systemPrompt).toBe('');
  });

  it('stores the opt-in preference and detects the installed CLI', async () => {
    const result = {
      installed: true,
      loggedIn: true,
      version: '0.170.0',
    };
    const status = vi.fn(async () => result);
    const model = new CodexCliSettings({ status, models: noModels });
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
    const model = new CodexCliSettings({ status, models: noModels });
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
    const model = new CodexCliSettings({ status, models: noModels });
    await model.check();
    expect(model.failed).toBe(true);
    expect(model.checking).toBe(false);
    await model.check();
    expect(model.failed).toBe(false);
    expect(model.status?.loggedIn).toBe(true);
  });

  it('loads live model choices and saves independent selections per task', async () => {
    const models = vi.fn(async () => catalogue);
    const preferences = new CodexCliSettings({
      status: async () => installed,
      models,
    });
    await preferences.check();
    expect(models).toHaveBeenCalledTimes(1);
    expect(getCodexSelection('discuss')).toEqual({});
    expect(getCodexSelection('search')).toEqual({});

    preferences.setEffort('discuss', 'high');
    preferences.setModel('search', 'codex-fast');
    preferences.setEffort('search', 'minimal');

    expect(getCodexSelection('discuss')).toEqual({ effort: 'high' });
    expect(getCodexSelection('search')).toEqual({
      model: 'codex-fast',
      effort: 'minimal',
    });
    expect(new CodexCliSettings().getSelection('search')).toEqual({
      model: 'codex-fast',
      effort: 'minimal',
    });
    expect(
      JSON.parse(
        localStorage.getItem('githome:codex-model-selections') ?? '{}',
      ),
    ).toEqual({
      discuss: { effort: 'high' },
      search: { model: 'codex-fast', effort: 'minimal' },
    });
  });

  it('offers only supported efforts and clears an incompatible effort after a model change', async () => {
    const preferences = new CodexCliSettings({
      status: async () => installed,
      models: async () => catalogue,
    });
    await preferences.check();

    preferences.setModel('discuss', 'unknown-model');
    preferences.setEffort('discuss', 'minimal');
    expect(getCodexSelection('discuss')).toEqual({});

    preferences.setEffort('discuss', 'ultra');
    expect(getCodexSelection('discuss')).toEqual({ effort: 'ultra' });
    preferences.setModel('discuss', 'codex-fast');
    expect(getCodexSelection('discuss')).toEqual({ model: 'codex-fast' });

    preferences.setEffort('discuss', 'medium');
    preferences.setModel('discuss', '');
    expect(getCodexSelection('discuss')).toEqual({ effort: 'medium' });
    preferences.setEffort('discuss', '');
    expect(getCodexSelection('discuss')).toEqual({});
  });

  it('reports model-list errors separately from CLI status and allows refreshing', async () => {
    const models = vi
      .fn<() => Promise<CodexModel[]>>()
      .mockRejectedValueOnce(new Error('Catalog offline'))
      .mockResolvedValueOnce(catalogue);
    const preferences = new CodexCliSettings({
      status: async () => installed,
      models,
    });

    await preferences.check();
    expect(preferences.status).toEqual(installed);
    expect(preferences.modelsFailed).toBe(true);
    expect(preferences.failed).toBe(false);
    expect(preferences.loadingModels).toBe(false);

    await preferences.check();
    expect(preferences.modelsFailed).toBe(false);
    expect(preferences.models).toEqual(catalogue);
  });

  it('does not offer an effort override for an unknown default model', async () => {
    const preferences = new CodexCliSettings({
      status: async () => installed,
      models: async () =>
        catalogue.map((entry) => ({ ...entry, isDefault: false })),
    });
    await preferences.check();
    expect(preferences.getReasoningModel('search')).toBeUndefined();
    preferences.setEffort('search', 'medium');
    expect(getCodexSelection('search')).toEqual({});
  });
});
