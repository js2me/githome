import { reaction } from '@xmob/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ReviewDiffScope } from '@/shared/lib/diff/review-session/side-by-side';
import type { Globals } from '@/shared/model/globals';

beforeEach(() => {
  vi.resetModules();
  const stored = new Map<string, string>();
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  });
});

afterEach(() => vi.unstubAllGlobals());

async function diffFactory() {
  const { GitDiffVM } = await import('../vm');
  return (id: string, sideBySideScope?: ReviewDiffScope) =>
    new GitDiffVM({} as Globals, {
      id,
      payload: {
        changes: [],
        discussions: [],
        searchRegistration: null,
        canComment: false,
        isSubmittingComment: false,
        submitCommentError: null,
        onAddComment: async () => false,
        onClearSubmitError: vi.fn(),
        sideBySideScope,
      },
    });
}

it('restores the chosen mode for the same request only, even after a reload', async () => {
  const makeDiff = await diffFactory();
  const scope = ['gitlab', 'work', 42, 17] as const;
  const diff = makeDiff('latest revision', scope);
  const seen = vi.fn();
  const stop = reaction(() => diff.sideBySide, seen);
  try {
    expect(diff.sideBySide).toBe(false);
    diff.toggleSideBySide();
    expect(seen).toHaveBeenCalledWith(true, false, expect.anything());
    expect(makeDiff('older revision', scope).sideBySide).toBe(true);
    expect(
      makeDiff('another request', ['gitlab', 'work', 42, 18]).sideBySide,
    ).toBe(false);
    expect(
      makeDiff('another repo', ['gitlab', 'work', 43, 17]).sideBySide,
    ).toBe(false);
    expect(
      makeDiff('another account', ['gitlab', 'other', 42, 17]).sideBySide,
    ).toBe(false);
  } finally {
    stop();
  }

  vi.resetModules();
  const afterReload = await diffFactory();
  const reopened = afterReload('reopened', scope);
  expect(reopened.sideBySide).toBe(true);
  reopened.toggleSideBySide();
  expect(afterReload('another revision', scope).sideBySide).toBe(false);
});

it('keeps standalone commit diffs off by default and toggles them locally', async () => {
  const makeDiff = await diffFactory();
  const commit = makeDiff('standalone commit');
  expect(commit.sideBySide).toBe(false);
  commit.toggleSideBySide();
  expect(commit.sideBySide).toBe(true);
  expect(makeDiff('another commit').sideBySide).toBe(false);
});
