import { observable, runInAction } from '@xmob/core';
import { expect, it, vi } from 'vitest';
import { ReviewDiffLayout } from '@/shared/lib/diff/review-session/layout';
import type { GitDiffVM } from '../vm';
import { pageStep, ReviewFilePager } from './files';

function fixture(singleFile: boolean) {
  const files = ['first', 'hidden', 'last'].map((fileKey) => ({
    fileKey,
    content: { leaveReviewedStack: vi.fn() },
    viewport: { reveal: vi.fn() },
  }));
  const activeFile = observable.box<string | null>(null);
  const viewportLayout = new ReviewDiffLayout();
  const onSelectPageFile = vi.fn();
  const payload = {
    activeFile,
    viewportLayout,
    onSelectPageFile,
    onToggleSingleFile: vi.fn(),
    changes: files,
    singleFile,
  };
  const pager = new ReviewFilePager({
    payload,
    visibleFiles: [files[0], files[2]],
  } as unknown as GitDiffVM);
  return { pager, payload, files };
}

it('does not intercept navigation in the full diff', () => {
  const { pager, payload } = fixture(false);
  expect(pager.current).toBeUndefined();
  pager.turn(1);
  expect(payload.onSelectPageFile).not.toHaveBeenCalled();
});

it('skips hidden groups, restores the tab selection and stops at either end', () => {
  const { pager, payload, files } = fixture(true);
  const controller = new AbortController();
  payload.viewportLayout.selectedFile = 'last';
  pager.mount(controller.signal);
  expect(pager.current).toBe(files[2]);
  pager.turn(1);
  expect(payload.onSelectPageFile).not.toHaveBeenCalled();
  pager.turn(-1);
  expect(payload.onSelectPageFile).toHaveBeenCalledWith('first');
  runInAction(() => payload.activeFile.set('first'));
  expect(payload.viewportLayout.selectedFile).toBe('first');
  expect(files[0].viewport.reveal).toHaveBeenCalledOnce();
  expect(files[1].viewport.reveal).not.toHaveBeenCalled();
  expect(files[2].content.leaveReviewedStack).toHaveBeenCalledOnce();
  pager.turn(-1);
  expect(payload.onSelectPageFile).toHaveBeenCalledTimes(1);
  pager.turn(1);
  expect(payload.onSelectPageFile).toHaveBeenLastCalledWith('last');
  controller.abort();
  runInAction(() => payload.activeFile.set('last'));
  expect(payload.viewportLayout.selectedFile).toBe('first');
});

it('uses physical keys across layouts and leaves shortcuts and input composition alone', () => {
  expect(pageStep({ code: 'KeyJ', key: 'о' } as KeyboardEvent)).toBe(1);
  expect(pageStep({ code: 'KeyK', key: 'л' } as KeyboardEvent)).toBe(-1);
  expect(pageStep({ code: 'BracketRight' } as KeyboardEvent)).toBe(1);
  expect(pageStep({ code: 'BracketLeft' } as KeyboardEvent)).toBe(-1);
  for (const field of [
    'defaultPrevented',
    'isComposing',
    'repeat',
    'altKey',
    'ctrlKey',
    'shiftKey',
    'metaKey',
  ] as const) {
    const event: Partial<KeyboardEvent> = { code: 'KeyJ', [field]: true };
    expect(pageStep(event as KeyboardEvent)).toBeUndefined();
  }
});
