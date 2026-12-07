import { afterEach, expect, it, vi } from 'vitest';
import type { FileGitDiff } from '..';
import { FileDiffViewport } from './file-viewport';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('keeps the last observed height without forcing layout on eviction', () => {
  vi.useFakeTimers();
  vi.stubGlobal('window', { getSelection: () => null });
  vi.stubGlobal('document', { activeElement: null });
  let onVisibility!: (visible: boolean) => void;
  let onSize!: (height: number) => void;
  const file = {
    parent: {
      payload: {},
      deferFileBodies: true,
      watchFileBody: (_: Element, notify: typeof onVisibility) => {
        onVisibility = notify;
      },
      watchFileSize: (_: Element, notify: typeof onSize) => {
        onSize = notify;
      },
    },
    comments: { isEditingComment: false },
    rows: { hasEditors: false },
  } as unknown as FileGitDiff;
  const viewport = new FileDiffViewport(file);
  const getBoundingClientRect = vi.fn(() => ({ bottom: 100, height: 920 }));
  const article = {
    contains: () => false,
    querySelector: () => null,
    getBoundingClientRect,
  } as unknown as HTMLElement;
  viewport.attachArticle(article);
  onVisibility(true);
  viewport.attachCard({ closest: () => article } as unknown as HTMLDivElement);
  onSize(920);
  getBoundingClientRect.mockClear();

  onVisibility(false);
  vi.advanceTimersByTime(150);

  expect(viewport.showBody).toBe(false);
  expect(viewport.measuredHeight).toBe(920);
  expect(getBoundingClientRect).not.toHaveBeenCalled();
  viewport.dispose();
});
