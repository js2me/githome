import { observable, runInAction } from '@xmob/core';
import { expect, it, vi } from 'vitest';
import { FileGitDiff } from '../file-git-diff';
import type { GitDiffVM } from '../vm';

it('drops late patches after a revision switch and never starts an unbounded fallback', async () => {
  let resolve!: (patch: { patch: string; local: boolean }) => void;
  let signal!: AbortSignal;
  const fallback = vi.fn();
  const load = vi.fn((_: unknown, request: AbortSignal) => {
    signal = request;
    return new Promise<{ patch: string; local: boolean }>((done) => {
      resolve = done;
    });
  });
  const payload = observable({
    headRef: 'a'.repeat(40),
    baseRef: 'b'.repeat(40),
    loadRequestedPatch: load,
    loadFileContent: fallback,
  });
  const queue = vi.fn();
  const file = new FileGitDiff(
    {
      payload,
      invalidateSearch: vi.fn(),
      scheduleCollapsedExpand: queue,
      cancelCollapsedExpand: vi.fn(),
    } as unknown as GitDiffVM,
    {
      old_path: 'file.ts',
      new_path: 'file.ts',
      deleted_file: false,
      new_file: true,
      renamed_file: false,
      too_large: true,
      diff: '',
    },
  );
  expect(queue).not.toHaveBeenCalled();
  expect(load).not.toHaveBeenCalled();
  const active = file.content.expandCollapsedFile();
  runInAction(() => {
    payload.headRef = 'c'.repeat(40);
  });
  expect(signal.aborted).toBe(true);
  resolve({ patch: 'stale', local: true });
  await active;
  expect(file.content.availableDiff).toBe('');
  expect(file.content.isLoadingCollapsedExpand).toBe(false);
  const current = file.content.expandCollapsedFile();
  resolve({ patch: '@@ -0,0 +1 @@\n+right', local: true });
  await current;
  expect(file.content.availableDiff).toContain('+right');
  expect(file.content.localPatch).toBe(true);
  expect(file.content.copyLabel).toBe('diff.copyPatch');
  expect(fallback).not.toHaveBeenCalled();
  file.dispose();
});
