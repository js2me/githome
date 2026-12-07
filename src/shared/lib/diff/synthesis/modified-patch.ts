import type { buildModifiedFileUnifiedDiff } from '../build-synthetic-diff';

// A wholesale rewrite can spend seconds in jsdiff. Never do that work on the
// renderer thread, even when the fallback patch was requested in the background.
export const buildModifiedPatch = (
  input: Parameters<typeof buildModifiedFileUnifiedDiff>,
  signal: AbortSignal,
): Promise<string> => {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL('./modified-patch.worker.ts', import.meta.url),
      { type: 'module' },
    );
    const finish = () => {
      signal.removeEventListener('abort', abort);
      worker.terminate();
    };
    const abort = () => {
      finish();
      reject(signal.reason);
    };
    const onError = () => {
      finish();
      reject(new Error('Could not reconstruct diff'));
    };
    worker.onmessage = ({ data }: MessageEvent<string>) => {
      finish();
      resolve(data);
    };
    worker.onerror = onError;
    worker.onmessageerror = onError;
    signal.addEventListener('abort', abort, { once: true });
    try {
      worker.postMessage(input);
    } catch (error) {
      finish();
      reject(error);
    }
  });
};
