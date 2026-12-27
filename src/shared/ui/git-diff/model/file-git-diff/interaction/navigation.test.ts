import type { Virtualizer } from '@tanstack/solid-virtual';
import { observable, runInAction } from '@xmob/core';
import { afterEach, expect, it, vi } from 'vitest';
import type { DiffExpandState } from '@/shared/lib/diff/expand-diff-context';
import type { FileGitDiff } from '..';
import { FileGitDiffNavigation } from './navigation';

vi.mock('@/shared/lib/code-view-preferences', () => ({
  codeFontSizeKey: { value: 13 },
  wrapSourceCodeKey: { value: false },
}));

afterEach(() => vi.unstubAllGlobals());

const makeNavigation = () => {
  const expand = observable({
    expandState: {} as DiffExpandState,
    fileCacheVersion: 0,
  });
  const invalidateSearch = vi.fn();
  const onActiveFileChange = vi.fn();
  const navigation = new FileGitDiffNavigation({
    expand,
    meta: { fileKey: 'file.ts' },
    parent: {
      invalidateSearch,
      payload: { onActiveFileChange },
      watchBodyOffset: () => vi.fn(),
    },
    rows: { watchResolvedThreads: vi.fn(), indexOfRow: () => 0 },
    selection: {},
  } as unknown as FileGitDiff);
  return { expand, invalidateSearch, navigation, onActiveFileChange };
};

const stubFrames = () => {
  const frames = new Map<number, FrameRequestCallback>();
  let next = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(++next, callback);
    return next;
  });
  vi.stubGlobal('cancelAnimationFrame', (frame: number) =>
    frames.delete(frame),
  );
  return () => {
    for (const [id, callback] of [...frames]) {
      if (frames.delete(id)) callback(0);
    }
  };
};

it('restarts search only if background file lines can affect expanded context', () => {
  const { expand, invalidateSearch, navigation } = makeNavigation();
  runInAction(() => {
    expand.fileCacheVersion += 1;
  });
  expect(invalidateSearch).not.toHaveBeenCalled();

  runInAction(() => {
    expand.expandState = { gap: 10 };
  });
  expect(invalidateSearch).toHaveBeenCalledOnce();

  runInAction(() => {
    expand.fileCacheVersion += 1;
  });
  expect(invalidateSearch).toHaveBeenCalledTimes(2);
  navigation.dispose();
});

it('cancels obsolete search jumps before and after the file body mounts', () => {
  const flushFrames = stubFrames();
  const { navigation, onActiveFileChange } = makeNavigation();
  const scrollIntoView = vi.fn();
  const body = { querySelector: () => ({ scrollIntoView }) };

  const deferred = new AbortController();
  navigation.scrollToSearchRow('stale-row', deferred.signal);
  deferred.abort();
  navigation.bodyRef(body as unknown as HTMLDivElement);
  flushFrames();

  const queued = new AbortController();
  navigation.scrollToSearchRow('stale-row', queued.signal);
  queued.abort();
  flushFrames();
  expect(scrollIntoView).not.toHaveBeenCalled();
  expect(onActiveFileChange).not.toHaveBeenCalled();
  navigation.dispose();
});

it('jumps straight to a virtual search row and selects its file', () => {
  const flushFrames = stubFrames();
  const scrollTo = vi.fn();
  vi.stubGlobal('CSS', { escape: (value: string) => value });
  vi.stubGlobal('window', { innerHeight: 700, scrollY: 100, scrollTo });
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );

  const { navigation, onActiveFileChange } = makeNavigation();
  const scrollToIndex = vi.fn();
  const bind = navigation.getViewportRef({
    measurementsCache: [{ start: 800, size: 20 }],
    measure: vi.fn(),
    options: { scrollMargin: 300 },
    scrollToIndex,
  } as unknown as Virtualizer<Window, HTMLDivElement>);
  navigation.scrollToSearchRow('target', new AbortController().signal);
  bind({
    clientWidth: 900,
    closest: () => null,
    getBoundingClientRect: () => ({ top: 150 }),
    querySelector: () => null,
    querySelectorAll: () => [],
  } as unknown as HTMLDivElement);
  flushFrames();

  expect(scrollTo).toHaveBeenCalledExactlyOnceWith({
    top: 410,
    behavior: 'instant',
  });
  expect(scrollToIndex).not.toHaveBeenCalled();
  expect(onActiveFileChange).toHaveBeenCalledExactlyOnceWith('file.ts');
  navigation.dispose();
});
