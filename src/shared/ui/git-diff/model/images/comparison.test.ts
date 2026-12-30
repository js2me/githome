import { onlineManager } from '@tanstack/query-core';
import { observable, runInAction } from '@xmob/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { FileGitDiff } from '../file-git-diff';
import {
  type DiffImageLoader,
  FileGitDiffImages,
} from '../file-git-diff/content/images';
import { comparisonSize, formatImageBytes } from './comparison';
import { MissingLfsImage, prepareImage } from './preview';

const blob = new Blob(['png'], { type: 'image/png' });
const urls = new Set<string>();
const loaders = new Set<FileGitDiffImages>();
beforeEach(() => {
  vi.stubGlobal(
    'Image',
    class {
      naturalWidth = 24;
      naturalHeight = 16;
      onload?: () => void;
      set src(_url: string) {
        queueMicrotask(() => this.onload?.());
      }
      async decode() {}
      removeAttribute() {}
    },
  );
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
    const url = `blob:${crypto.randomUUID()}`;
    urls.add(url);
    return url;
  });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => {
    expect(urls.delete(url)).toBe(true);
  });
});
afterEach(() => {
  for (const images of loaders) images.dispose();
  loaders.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  onlineManager.setOnline(true);
  expect(urls.size).toBe(0);
});

function fixture(loadFileImage: DiffImageLoader) {
  const head = observable.box('head');
  const images = new FileGitDiffImages({
    change: { old_path: 'old.png', new_path: 'new.png' },
    parent: {
      payload: {
        baseRef: 'base',
        get headRef() {
          return head.get();
        },
        loadFileImage,
      },
    },
  } as unknown as FileGitDiff);
  loaders.add(images);
  return { images, head };
}

it('keeps one scale for both snapshots and never marks undecoded content ready', async () => {
  const load = vi.fn<DiffImageLoader>().mockResolvedValue(blob);
  const { images } = fixture(load);
  expect(load).not.toHaveBeenCalled();
  images.show();
  expect(images.before.status).toBe('loading');
  expect(images.comparison).toBeUndefined();
  await vi.waitFor(() => expect(images.comparison).toBeDefined());
  const { before, after } = images.comparison!.pair;
  expect(before).toMatchObject({
    path: 'old.png',
    width: 24,
    height: 16,
    bytes: 3,
  });
  const pair = { before, after: { ...after, width: 18, height: 22 } };
  expect(comparisonSize(pair, 'swipe')).toEqual({ width: 24, height: 22 });
  expect(comparisonSize(pair, 'split')).toEqual({ width: 48, height: 22 });
  expect(formatImageBytes(1_200_000)).toContain('1.2');
  images.setPosition(120);
  expect(images.position).toBe(100);
  images.setPosition(-1);
  expect(images.position).toBe(0);
  images.setPosition(Number.NaN);
  expect(images.position).toBe(0);
  images.setMode('blend');
  images.openComparison();
  images.decodeFailed('before', 'blob:outdated');
  expect(images.opened).toBeTruthy();
  images.decodeFailed('before', before.url);
  expect(images.opened).toBeNull();
  expect(images.mode).toBe('split');
  expect(images.before.status).toBe('invalid');
  expect(urls.has(before.url)).toBe(false);
});

it('retries only failed sides and ignores duplicate retry clicks', async () => {
  const load = vi
    .fn<DiffImageLoader>()
    .mockRejectedValueOnce(new Error('failed'))
    .mockResolvedValue(blob);
  const { images } = fixture(load);
  images.show();
  await vi.waitFor(() => expect(images.after.status).toBe('ready'));
  expect(images.before.status).toBe('error');
  images.retry('before');
  images.retry('before');
  images.retry('after');
  await vi.waitFor(() => expect(images.comparison).toBeDefined());
  expect(load.mock.calls.map(([path, ref]) => [path, ref])).toEqual([
    ['old.png', 'base'],
    ['new.png', 'head'],
    ['old.png', 'base'],
  ]);
});

it('serves saved images offline and waits until a missing side is visible to retry', async () => {
  onlineManager.setOnline(false);
  const load = vi
    .fn<DiffImageLoader>()
    .mockResolvedValueOnce(blob)
    .mockRejectedValueOnce(new LocalizedError('connection.offline'))
    .mockResolvedValue(blob);
  const { images } = fixture(load);
  images.show();
  await vi.waitFor(() => expect(images.before.status).toBe('ready'));
  expect(images.after.status).toBe('offline');
  images.attach(null);
  onlineManager.setOnline(true);
  expect(load).toHaveBeenCalledTimes(2);
  images.show();
  await vi.waitFor(() => expect(images.comparison).toBeDefined());
  expect(load).toHaveBeenCalledTimes(3);
});

it('ignores stale results, revokes previews and closes the viewer when revisions change', async () => {
  const late = Promise.withResolvers<Blob>();
  const load = vi
    .fn<DiffImageLoader>()
    .mockReturnValueOnce(late.promise)
    .mockResolvedValue(blob);
  const { images, head } = fixture(load);
  images.show();
  runInAction(() => head.set('next'));
  expect(load.mock.calls[0][2].aborted).toBe(true);
  await vi.waitFor(() => expect(images.comparison).toBeDefined());
  const old = images.comparison!.pair;
  images.openComparison();
  images.setPosition(20);
  images.setMode('difference');
  late.resolve(blob);
  await late.promise;
  expect(images.comparison?.pair).toEqual(old);
  runInAction(() => head.set('last'));
  expect(images.opened).toBeNull();
  expect(images.mode).toBe('split');
  expect(images.position).toBe(50);
  expect(urls.has(old.before.url)).toBe(false);
  expect(urls.has(old.after.url)).toBe(false);
  images.dispose();
  expect(load.mock.calls.at(-1)?.[2].aborted).toBe(true);
});

it('detects unresolved LFS pointers and stops before decoding aborted images', async () => {
  const pointer = new Blob([
    'version https://git-lfs.github.com/spec/v1\noid sha256:' +
      'a'.repeat(64) +
      '\nsize 128\n',
  ]);
  await expect(
    prepareImage('photo.jpg', pointer, new AbortController().signal),
  ).rejects.toThrow(MissingLfsImage);
  await expect(
    prepareImage('photo.jpg', blob, AbortSignal.abort()),
  ).rejects.toMatchObject({ name: 'AbortError' });
  expect(URL.createObjectURL).not.toHaveBeenCalled();
});
