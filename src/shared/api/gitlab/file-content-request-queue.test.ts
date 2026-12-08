import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GitLabApiError } from './client';
import { enqueueGitLabFileContentRequest } from './file-content-request-queue';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('starts foreground work on the next free slot without exceeding the download limit', async () => {
  const first = Promise.withResolvers<string>();
  const second = Promise.withResolvers<string>();
  const background = vi.fn(async () => 'background');
  const foreground = vi.fn(async () => 'foreground');
  const name = 'priority-under-load';

  const a = enqueueGitLabFileContentRequest(name, () => first.promise);
  const b = enqueueGitLabFileContentRequest(name, () => second.promise);
  await vi.advanceTimersByTimeAsync(50);

  const c = enqueueGitLabFileContentRequest(name, background);
  const d = enqueueGitLabFileContentRequest(name, foreground, undefined, true);
  await vi.advanceTimersByTimeAsync(500);
  expect(foreground).not.toHaveBeenCalled();
  expect(background).not.toHaveBeenCalled();

  first.resolve('first');
  await vi.advanceTimersByTimeAsync(0);
  await expect(d).resolves.toBe('foreground');
  expect(background).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(50);
  await expect(c).resolves.toBe('background');
  second.resolve('second');
  await expect(Promise.all([a, b])).resolves.toEqual(['first', 'second']);
});

it('does not let a foreground request bypass GitLab retry-after', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const background = vi
    .fn<() => Promise<string>>()
    .mockRejectedValueOnce(new GitLabApiError(429, 1_000))
    .mockResolvedValueOnce('retry');
  const foreground = vi.fn(async () => 'selected');
  const name = 'priority-during-retry';
  const retry = enqueueGitLabFileContentRequest(name, background);
  await vi.advanceTimersByTimeAsync(0);
  const selected = enqueueGitLabFileContentRequest(
    name,
    foreground,
    undefined,
    true,
  );

  await vi.advanceTimersByTimeAsync(999);
  expect(foreground).not.toHaveBeenCalled();
  expect(background).toHaveBeenCalledTimes(1);

  await vi.advanceTimersByTimeAsync(1);
  await expect(selected).resolves.toBe('selected');
  expect(background).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(50);
  await expect(retry).resolves.toBe('retry');
});

it('drops a queued foreground download when the selection is aborted', async () => {
  const control = new AbortController();
  const foreground = vi.fn(async () => 'selected');
  const name = 'cancel-priority';
  const background = enqueueGitLabFileContentRequest(
    name,
    async () => 'background',
  );
  const selected = enqueueGitLabFileContentRequest(
    name,
    foreground,
    control.signal,
    true,
  );
  const rejection = expect(selected).rejects.toMatchObject({
    name: 'AbortError',
  });
  control.abort();
  await rejection;
  await vi.advanceTimersByTimeAsync(100);
  expect(foreground).not.toHaveBeenCalled();
  await expect(background).resolves.toBe('background');
});
