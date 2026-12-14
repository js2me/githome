import { expect, it } from 'vitest';
import { isTransportError } from './transport-error';

it.each([
  new TypeError('Failed to fetch'),
  new TypeError('NetworkError when attempting to fetch resource.'),
  new TypeError('Load failed'),
  new TypeError('terminated'),
  new DOMException('Timed out', 'TimeoutError'),
  Object.assign(new Error(), { code: 'UnknownHostException' }),
  Object.assign(new Error(), { code: 'SocketTimeoutException' }),
  Object.assign(new Error(), { code: 'ConnectException' }),
  ...[502, 503, 504].map((status) => Object.assign(new Error(), { status })),
])('recognizes a transport interruption (%s)', (error) => {
  expect(isTransportError(error)).toBe(true);
});

it.each([
  new DOMException('Navigation', 'AbortError'),
  new TypeError("Cannot read properties of undefined (reading 'fetch')"),
  new SyntaxError('Unexpected token'),
  Object.assign(new Error(), { code: 'SSLHandshakeException' }),
  ...[401, 403, 404, 429].map((status) =>
    Object.assign(new Error(), { status }),
  ),
])('does not retry unrelated failures as network outages (%s)', (error) => {
  expect(isTransportError(error)).toBe(false);
});
