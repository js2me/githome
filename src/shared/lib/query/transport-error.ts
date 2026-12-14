// Capacitor's native HTTP bridge reports Java exception names in error.code.
const androidNetworkErrors = new Set([
  'UnknownHostException',
  'ConnectException',
  'NoRouteToHostException',
  'SocketException',
  'SocketTimeoutException',
  'EOFException',
]);

// A proxy can lose its upstream connection while the device stays online.
export function isTransportError(error: unknown) {
  if (error instanceof TypeError)
    return /failed to fetch|fetch failed|network|load failed|^terminated$/i.test(
      error.message,
    );
  if (!(error instanceof Error)) return false;
  if (error.name === 'TimeoutError' || error.name === 'NetworkError')
    return true;
  if (
    'code' in error &&
    typeof error.code === 'string' &&
    androidNetworkErrors.has(error.code)
  )
    return true;
  return (
    'status' in error &&
    (error.status === 502 || error.status === 503 || error.status === 504)
  );
}

interface ReadState {
  error: unknown;
  failureReason: unknown;
}

export function hasTransportFailure(query: ReadState) {
  return isTransportError(query.failureReason ?? query.error);
}

export function isReadUnavailable(query: ReadState & { isPaused: boolean }) {
  return query.isPaused || hasTransportFailure(query);
}
