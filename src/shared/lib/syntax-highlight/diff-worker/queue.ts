import type {
  DiffDecorationRequest,
  DiffDecorationResponse,
  DiffGrammarPreload,
} from './protocol';

export interface DiffDecorationSource {
  distance(): number;
  nextTask():
    | {
        request: DiffDecorationRequest;
        receive(response: DiffDecorationResponse): void;
      }
    | undefined;
}

type Task = NonNullable<ReturnType<DiffDecorationSource['nextTask']>>;

interface Job {
  source: DiffDecorationSource;
  task: Task;
  retried: boolean;
  timer?: ReturnType<typeof setTimeout>;
}

const REQUEST_TIMEOUT_MS = 4_000;
const INPUT_IDLE_MS = 120;
const SCROLL_IDLE_MS = 48;
const JUMP_IDLE_MS = 24;
const sources = new Set<DiffDecorationSource>();
let worker: Worker | undefined;
let hasWork = false;
let pending: Job | undefined;
let scheduled = false;
let resumeAt = -Infinity;
let lastScrollAt = -Infinity;
let completed: { job: Job; result: DiffDecorationResponse } | undefined;

// Keep worker results out of the rendering path during scrolling and typing.
export const deferDiffDecoration = () => {
  resumeAt = performance.now() + INPUT_IDLE_MS;
};

// A scroll triggered by the editor must not shorten the typing pause.
export const deferDiffDecorationForScroll = (jump = false) => {
  const now = performance.now();
  // Only shorten the first pause after a jump with no viewport overlap.
  // A second scroll can arrive after that pause on a slow display.
  const isolated = jump && now - lastScrollAt >= SCROLL_IDLE_MS;
  lastScrollAt = now;
  const delay = isolated ? JUMP_IDLE_MS : SCROLL_IDLE_MS;
  resumeAt = Math.max(resumeAt, now + delay);
};

const complete = (job: Job, result?: DiffDecorationResponse) => {
  clearTimeout(job.timer);
  pending = undefined;
  try {
    if (result) {
      if (performance.now() < resumeAt) completed = { job, result };
      else job.task.receive(result);
    }
  } finally {
    schedule();
  }
};

const discardWorker = () => {
  const failed = worker;
  worker = undefined;
  hasWork = false;
  failed?.terminate();
};

const recover = (job: Job) => {
  if (pending !== job) return;
  discardWorker();
  const visible = sources.has(job.source);
  const { request } = job.task;
  // Only a first syntax chunk can be retried on a worker without grammar state.
  if (visible && !job.retried && (request.type === 'words' || !request.start)) {
    clearTimeout(job.timer);
    send({ source: job.source, task: job.task, retried: true });
  } else {
    complete(job, visible ? { type: 'error' } : undefined);
  }
};

const getWorker = () => {
  if (worker) return worker;
  const instance = new Worker(new URL('./worker.ts', import.meta.url), {
    type: 'module',
  });
  worker = instance;
  instance.onmessage = ({ data }: MessageEvent<DiffDecorationResponse>) => {
    if (worker !== instance || !pending) return;
    if (data.type === 'error') recover(pending);
    else complete(pending, data);
  };
  const onFailure = () => {
    if (worker !== instance) return;
    if (pending) recover(pending);
    else discardWorker();
  };
  instance.onerror = onFailure;
  instance.onmessageerror = onFailure;
  return instance;
};

// Start loading the first grammar while the review lays out file cards.
// Preloading is one-way and must never consume a queued task's response.
export function preloadDiffWorker(
  request?: Omit<DiffGrammarPreload, 'type' | 'sample'> & { patch: string },
) {
  if (hasWork || typeof Worker === 'undefined') return;
  try {
    const instance = getWorker();
    if (request) {
      // Bound speculative work even for minified files or huge patches.
      const sample = request.patch
        .slice(0, 2048)
        .split('\n')
        .filter((line) => /^[ +-]/.test(line))
        .slice(0, 8)
        .map((line) => line.slice(1))
        .join('\n');
      instance.postMessage({
        type: 'preload',
        language: request.language,
        theme: request.theme,
        sample,
      } satisfies DiffGrammarPreload);
      hasWork = true;
    }
  } catch {
    // Normal requests still get their own retry on a fresh worker.
    discardWorker();
  }
}

function send(job: Job) {
  pending = job;
  try {
    const instance = getWorker();
    hasWork = true;
    job.timer = setTimeout(() => recover(job), REQUEST_TIMEOUT_MS);
    instance.postMessage(job.task.request);
  } catch {
    recover(job);
  }
}

const pump = () => {
  scheduled = false;
  if (pending) return;
  if (performance.now() < resumeAt) {
    schedule();
    return;
  }
  if (completed) {
    const { job, result } = completed;
    completed = undefined;
    try {
      // Applying the answer also advances the stream's grammar cursor.
      job.task.receive(result);
    } finally {
      schedule();
    }
    return;
  }
  if (!sources.size) return;
  // No need to read geometry when there is only one visible source.
  const candidates =
    sources.size === 1
      ? [...sources]
      : [...sources]
          .map((source) => ({ source, distance: source.distance() }))
          .sort((a, b) => a.distance - b.distance)
          .map(({ source }) => source);
  for (const source of candidates) {
    sources.delete(source);
    const task = source.nextTask();
    if (!task) continue;
    sources.add(source);
    send({ source, task, retried: false });
    return;
  }
};

function schedule() {
  if (scheduled || pending || (!completed && !sources.size)) return;
  scheduled = true;
  setTimeout(pump, Math.max(0, Math.ceil(resumeAt - performance.now())));
}

export const requestDiffDecoration = (source: DiffDecorationSource) => {
  sources.add(source);
  schedule();
};

export const removeDiffDecoration = (source: DiffDecorationSource) => {
  sources.delete(source);
};
