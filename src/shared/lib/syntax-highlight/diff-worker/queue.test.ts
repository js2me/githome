import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { DiffDecorationRequest, DiffDecorationResponse } from './protocol';
import type { DiffDecorationSource } from './queue';

class MockWorker {
  static instances: MockWorker[] = [];
  onmessage?: (event: { data: DiffDecorationResponse }) => void;
  onerror?: () => void;
  readonly postMessage = vi.fn();
  readonly terminate = vi.fn();

  constructor() {
    MockWorker.instances.push(this);
  }

  respond(data: DiffDecorationResponse) {
    this.onmessage?.({ data });
  }
}

const syntax = {
  type: 'syntax',
  tokens: [],
} as const satisfies DiffDecorationResponse;

const fileTask = (id: string, language: 'typescript' | 'tsx') => {
  const request: DiffDecorationRequest = {
    type: 'syntax',
    id,
    start: 0,
    language,
    theme: 'dracula-official',
    lines: ['export const value = 1;'],
    emit: true,
  };
  const receive = vi.fn();
  const source: DiffDecorationSource = {
    distance: () => 0,
    nextTask: () =>
      receive.mock.calls.length ? undefined : { request, receive },
  };
  return { source, request, receive };
};

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubGlobal('Worker', MockWorker);
  MockWorker.instances = [];
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('restarts a failed worker and keeps decorating neighbouring files', async () => {
  const { requestDiffDecoration } = await import('./queue');
  const tsx = fileTask('first', 'tsx');
  requestDiffDecoration(tsx.source);
  await vi.advanceTimersToNextTimerAsync();
  const [original] = MockWorker.instances;
  original.respond(syntax);
  expect(tsx.receive).toHaveBeenCalledWith(syntax);

  const ts = fileTask('second', 'typescript');
  const next = fileTask('third', 'tsx');
  requestDiffDecoration(ts.source);
  requestDiffDecoration(next.source);
  await vi.advanceTimersToNextTimerAsync();
  expect(original.postMessage).toHaveBeenLastCalledWith(ts.request);
  original.onerror?.();

  const replacement = MockWorker.instances[1];
  expect(original.terminate).toHaveBeenCalledOnce();
  expect(replacement.postMessage).toHaveBeenCalledWith(ts.request);
  original.respond(syntax);
  expect(ts.receive).not.toHaveBeenCalled();
  replacement.respond(syntax);
  expect(ts.receive).toHaveBeenCalledWith(syntax);

  await vi.advanceTimersToNextTimerAsync();
  expect(replacement.postMessage).toHaveBeenLastCalledWith(next.request);
  replacement.respond(syntax);
  expect(next.receive).toHaveBeenCalledWith(syntax);
});

it('lets other files continue if a job never responds even after one retry', async () => {
  const { requestDiffDecoration } = await import('./queue');
  const stalled = fileTask('stalled', 'typescript');
  const next = fileTask('next', 'tsx');
  requestDiffDecoration(stalled.source);
  requestDiffDecoration(next.source);

  await vi.advanceTimersToNextTimerAsync();
  const [original] = MockWorker.instances;
  expect(original.postMessage).toHaveBeenCalledWith(stalled.request);
  await vi.advanceTimersToNextTimerAsync();
  const replacement = MockWorker.instances[1];
  expect(original.terminate).toHaveBeenCalledOnce();
  expect(replacement.postMessage).toHaveBeenCalledWith(stalled.request);
  await vi.advanceTimersToNextTimerAsync();
  expect(stalled.receive).toHaveBeenCalledExactlyOnceWith({ type: 'error' });

  await vi.advanceTimersToNextTimerAsync();
  const continuing = MockWorker.instances[2];
  expect(continuing.postMessage).toHaveBeenCalledWith(next.request);
  continuing.respond(syntax);
  expect(next.receive).toHaveBeenCalledWith(syntax);
});

it('only reads distance to the viewport when choosing among several sources', async () => {
  const { requestDiffDecoration } = await import('./queue');
  const far = fileTask('far', 'tsx');
  const near = fileTask('near', 'typescript');
  const farDistance = vi.spyOn(far.source, 'distance').mockReturnValue(100);
  const nearDistance = vi.spyOn(near.source, 'distance').mockReturnValue(0);

  requestDiffDecoration(far.source);
  await vi.advanceTimersToNextTimerAsync();
  const [worker] = MockWorker.instances;
  expect(worker.postMessage).toHaveBeenLastCalledWith(far.request);
  expect(farDistance).not.toHaveBeenCalled();
  worker.respond(syntax);

  requestDiffDecoration(near.source);
  await vi.advanceTimersToNextTimerAsync();
  expect(worker.postMessage).toHaveBeenLastCalledWith(near.request);
  expect(farDistance).toHaveBeenCalledOnce();
  expect(nearDistance).toHaveBeenCalledOnce();
});

it('defers new work and in-flight answers until typing settles', async () => {
  const { deferDiffDecoration, requestDiffDecoration } = await import(
    './queue'
  );
  const first = fileTask('first', 'tsx');
  const next = fileTask('next', 'typescript');

  deferDiffDecoration();
  requestDiffDecoration(first.source);
  await vi.advanceTimersByTimeAsync(100);
  expect(MockWorker.instances).toHaveLength(0);
  await vi.advanceTimersByTimeAsync(25);
  const [worker] = MockWorker.instances;
  expect(worker.postMessage).toHaveBeenCalledWith(first.request);

  deferDiffDecoration();
  requestDiffDecoration(next.source);
  worker.respond(syntax);
  await vi.advanceTimersByTimeAsync(100);
  expect(first.receive).not.toHaveBeenCalled();
  expect(worker.postMessage).toHaveBeenCalledTimes(1);
  deferDiffDecoration();
  await vi.advanceTimersByTimeAsync(115);
  expect(first.receive).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(10);
  expect(first.receive).toHaveBeenCalledExactlyOnceWith(syntax);
  expect(worker.postMessage).toHaveBeenLastCalledWith(next.request);
});

it('resumes promptly after scrolling without interrupting typing', async () => {
  const {
    deferDiffDecoration,
    deferDiffDecorationForScroll,
    requestDiffDecoration,
  } = await import('./queue');
  const first = fileTask('first', 'tsx');
  deferDiffDecorationForScroll();
  requestDiffDecoration(first.source);
  await vi.advanceTimersByTimeAsync(30);
  deferDiffDecorationForScroll();
  await vi.advanceTimersByTimeAsync(30);
  expect(MockWorker.instances).toHaveLength(0);
  await vi.advanceTimersByTimeAsync(20);
  const [worker] = MockWorker.instances;
  expect(worker.postMessage).toHaveBeenCalledWith(first.request);

  deferDiffDecoration();
  await vi.advanceTimersByTimeAsync(20);
  deferDiffDecorationForScroll();
  worker.respond(syntax);
  await vi.advanceTimersByTimeAsync(80);
  expect(first.receive).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(25);
  expect(first.receive).toHaveBeenCalledExactlyOnceWith(syntax);
});

it('warms only once and reuses the same worker for real requests', async () => {
  const { preloadDiffWorker, requestDiffDecoration } = await import('./queue');
  const first = fileTask('first', 'typescript');
  const preload = {
    patch: '@@ -0,0 +1 @@\n+const x = 1;',
    language: 'typescript',
    theme: 'dracula-official',
  } as const;
  preloadDiffWorker();
  preloadDiffWorker(preload);
  preloadDiffWorker(preload);
  const [worker] = MockWorker.instances;
  expect(worker.postMessage).toHaveBeenCalledExactlyOnceWith({
    type: 'preload',
    language: preload.language,
    theme: preload.theme,
    sample: 'const x = 1;',
  });
  requestDiffDecoration(first.source);
  await vi.advanceTimersToNextTimerAsync();
  expect(MockWorker.instances).toHaveLength(1);
  expect(worker.postMessage).toHaveBeenLastCalledWith(first.request);
  worker.respond(syntax);
  expect(first.receive).toHaveBeenCalledExactlyOnceWith(syntax);
});

it('replaces a worker that failed before the first request', async () => {
  const { preloadDiffWorker, requestDiffDecoration } = await import('./queue');
  preloadDiffWorker();
  const [failed] = MockWorker.instances;
  failed.onerror?.();
  expect(failed.terminate).toHaveBeenCalledOnce();
  const first = fileTask('first', 'typescript');
  requestDiffDecoration(first.source);
  await vi.advanceTimersToNextTimerAsync();
  failed.respond(syntax);
  expect(first.receive).not.toHaveBeenCalled();
  MockWorker.instances[1].respond(syntax);
  expect(first.receive).toHaveBeenCalledExactlyOnceWith(syntax);
});

it('starts a distant jump sooner but keeps the full pause on subsequent frames', async () => {
  const { deferDiffDecorationForScroll, requestDiffDecoration } = await import(
    './queue'
  );
  const first = fileTask('first', 'tsx');
  deferDiffDecorationForScroll(true);
  requestDiffDecoration(first.source);
  await vi.advanceTimersByTimeAsync(17);
  expect(MockWorker.instances).toHaveLength(0);
  await vi.advanceTimersByTimeAsync(8);
  const [worker] = MockWorker.instances;
  expect(worker.postMessage).toHaveBeenCalledWith(first.request);

  deferDiffDecorationForScroll(true);
  worker.respond(syntax);
  await vi.advanceTimersByTimeAsync(16);
  deferDiffDecorationForScroll(true);
  await vi.advanceTimersByTimeAsync(40);
  expect(first.receive).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(10);
  expect(first.receive).toHaveBeenCalledExactlyOnceWith(syntax);
});

it('preserves the full typing pause when the editor moves by a viewport', async () => {
  const {
    deferDiffDecoration,
    deferDiffDecorationForScroll,
    requestDiffDecoration,
  } = await import('./queue');
  const first = fileTask('first', 'tsx');
  deferDiffDecoration();
  deferDiffDecorationForScroll(true);
  requestDiffDecoration(first.source);
  await vi.advanceTimersByTimeAsync(116);
  expect(MockWorker.instances).toHaveLength(0);
  await vi.advanceTimersByTimeAsync(5);
  expect(MockWorker.instances[0].postMessage).toHaveBeenCalledWith(
    first.request,
  );
});

it('keeps a full scroll pause across large steps at 30 Hz', async () => {
  const { deferDiffDecorationForScroll, requestDiffDecoration } = await import(
    './queue'
  );
  const first = fileTask('first', 'tsx');
  deferDiffDecorationForScroll(true);
  await vi.advanceTimersByTimeAsync(33);
  deferDiffDecorationForScroll(true);
  requestDiffDecoration(first.source);
  await vi.advanceTimersByTimeAsync(40);
  expect(MockWorker.instances).toHaveLength(0);
  await vi.advanceTimersByTimeAsync(10);
  expect(MockWorker.instances[0].postMessage).toHaveBeenCalledWith(
    first.request,
  );
});
