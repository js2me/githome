const LINK_TIMEOUT_MS = 10_000;

export async function withLinkTimeout<T>(
  signal: AbortSignal,
  lookup: (signal: AbortSignal) => Promise<T>,
) {
  signal.throwIfAborted();
  const timeout = new AbortController();
  const request = AbortSignal.any([signal, timeout.signal]);
  const timer = setTimeout(() => {
    timeout.abort(
      new DOMException('GitLab link lookup timed out', 'TimeoutError'),
    );
  }, LINK_TIMEOUT_MS);
  // Stop waiting even when the transport ignores cancellation.
  const aborted = new Promise<never>((_, reject) => {
    request.onabort = () => reject(request.reason);
  });
  try {
    return await Promise.race([lookup(request), aborted]);
  } finally {
    clearTimeout(timer);
    request.onabort = null;
  }
}
