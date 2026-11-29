import type { DiffDecorationRequest, DiffDecorationResponse } from './protocol';

export interface DiffDecorationSource {
  distance(): number;
  nextTask():
    | {
        request: DiffDecorationRequest;
        receive(response: DiffDecorationResponse): void;
      }
    | undefined;
}

const sources = new Set<DiffDecorationSource>();
let worker: Worker | undefined;
let receive: ((response: DiffDecorationResponse) => void) | undefined;
let scheduled = false;
let unavailable = false;

const complete = (result: DiffDecorationResponse) => {
  const callback = receive;
  receive = undefined;
  callback?.(result);
  schedule();
};

const pump = () => {
  scheduled = false;
  if (receive || !sources.size || unavailable) return;
  const candidates = [...sources]
    .map((source) => ({ source, distance: source.distance() }))
    .sort((a, b) => a.distance - b.distance);
  for (const { source } of candidates) {
    sources.delete(source);
    const task = source.nextTask();
    if (!task) continue;
    sources.add(source);
    try {
      if (!worker) {
        worker = new Worker(new URL('./worker.ts', import.meta.url), {
          type: 'module',
        });
        worker.onmessage = ({ data }: MessageEvent<DiffDecorationResponse>) =>
          complete(data);
        worker.onerror = () => {
          worker?.terminate();
          worker = undefined;
          unavailable = true;
          sources.clear();
          complete({ type: 'error' });
        };
      }
      receive = task.receive;
      worker.postMessage(task.request);
    } catch {
      unavailable = true;
      sources.clear();
      complete({ type: 'error' });
    }
    return;
  }
};

function schedule() {
  if (scheduled || receive || !sources.size || unavailable) return;
  scheduled = true;
  setTimeout(pump, 0);
}

export const requestDiffDecoration = (source: DiffDecorationSource) => {
  if (unavailable) return;
  sources.add(source);
  schedule();
};

export const removeDiffDecoration = (source: DiffDecorationSource) => {
  sources.delete(source);
};
