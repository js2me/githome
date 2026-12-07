import { afterEach, expect, it, vi } from 'vitest';
import { buildModifiedPatch } from './modified-patch';

const input: Parameters<typeof buildModifiedPatch>[0] = [
  'before.ts',
  'after.ts',
  'before\n',
  'after\n',
];

class FakeWorker {
  static last?: FakeWorker;
  onmessage?: (event: MessageEvent<string>) => void;
  onerror?: () => void;
  postMessage = vi.fn();
  terminate = vi.fn();

  constructor() {
    FakeWorker.last = this;
  }
}

afterEach(() => {
  FakeWorker.last = undefined;
  vi.unstubAllGlobals();
});

it('releases the worker after receiving the patch', async () => {
  vi.stubGlobal('Worker', FakeWorker);
  const controller = new AbortController();
  const result = buildModifiedPatch(input, controller.signal);
  const worker = FakeWorker.last!;
  expect(worker.postMessage).toHaveBeenCalledExactlyOnceWith(input);

  worker.onmessage?.(new MessageEvent('message', { data: 'unified patch' }));
  await expect(result).resolves.toBe('unified patch');
  controller.abort();
  expect(worker.terminate).toHaveBeenCalledTimes(1);
});

it('stops an in-flight worker if the file diff is disposed', async () => {
  vi.stubGlobal('Worker', FakeWorker);
  const controller = new AbortController();
  const result = buildModifiedPatch(input, controller.signal);
  controller.abort();
  await expect(result).rejects.toMatchObject({ name: 'AbortError' });
  expect(FakeWorker.last?.terminate).toHaveBeenCalledTimes(1);
});

it('rejects worker errors without leaving a worker running', async () => {
  vi.stubGlobal('Worker', FakeWorker);
  const result = buildModifiedPatch(input, new AbortController().signal);
  FakeWorker.last?.onerror?.();
  await expect(result).rejects.toThrow('Could not reconstruct diff');
  expect(FakeWorker.last?.terminate).toHaveBeenCalledTimes(1);
});

it('does not start work for an already cancelled request', async () => {
  vi.stubGlobal('Worker', FakeWorker);
  await expect(
    buildModifiedPatch(input, AbortSignal.abort()),
  ).rejects.toMatchObject({
    name: 'AbortError',
  });
  expect(FakeWorker.last).toBeUndefined();
});
