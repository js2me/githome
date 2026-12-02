import { request } from 'node:http';
import { Buffer } from 'node:buffer';

const methods = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE']);
const bodyLimit = 256 * 1024;
const resultLimit = 64 * 1024;
const proxyPrefix = '/v1/upstream';

export function readProxyCredentials(env) {
  const url = /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})\/v1\/upstream\/?$/.exec(
    env.GITHOME_AGENT_PROXY_URL ?? '',
  );
  const token = env.GITHOME_AGENT_PROXY_TOKEN;
  if (!url || Number(url[1]) > 65535 || !/^[A-Za-z0-9._~-]{16,256}$/.test(token ?? '')) {
    throw new Error('Set GITHOME_AGENT_PROXY_URL and GITHOME_AGENT_PROXY_TOKEN from GitHome settings.');
  }
  return { port: Number(url[1]), token };
}

const printablePath = /^[\x21-\x7e]+$/;

function readRequest(args) {
  if (args === null || typeof args !== 'object' || Array.isArray(args) ||
      Object.keys(args).some(key => !['method', 'path', 'body', 'accept'].includes(key))) {
    throw new Error('Expected method, path, and optional body and accept.');
  }
  const { method, path, accept = 'application/json' } = args;
  if (!methods.has(method)) throw new Error('Unsupported HTTP method.');
  if (typeof path !== 'string' || path.length > 8192 || !path.startsWith('/') ||
      path.startsWith('//') || !printablePath.test(path) || /[#\\]/.test(path)) {
    throw new Error('Use an origin-relative provider path, for example /api/v4/projects.');
  }
  const pathname = path.split('?', 1)[0];
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    throw new Error('Path encoding is invalid.');
  }
  if (decoded.startsWith('//') || /[\x00-\x1f\x7f\\]/.test(decoded) ||
      decoded.split('/').some(segment => segment === '.' || segment === '..')) {
    throw new Error('Provider path cannot contain traversal segments.');
  }
  if (typeof accept !== 'string' || accept.length > 256 || !/^[\x20-\x7e]+$/.test(accept)) {
    throw new Error('Invalid Accept header.');
  }
  const hasBody = Object.hasOwn(args, 'body');
  if (hasBody && (method === 'GET' || method === 'HEAD')) {
    throw new Error('GET and HEAD cannot include a body.');
  }
  const body = hasBody ? JSON.stringify(args.body) : undefined;
  if (body && Buffer.byteLength(body) > bodyLimit) throw new Error('Request body is too large.');
  return { method, path: `${proxyPrefix}${path}`, accept, body };
}

async function readResult(response) {
  const chunks = [];
  let bytes = 0;
  let truncated = false;
  for await (const chunk of response) {
    const remaining = resultLimit - bytes;
    chunks.push(chunk.subarray(0, remaining));
    bytes += Math.min(chunk.length, remaining);
    if (chunk.length > remaining) {
      truncated = true;
      break;
    }
  }
  const contentType = response.headers['content-type'] ?? null;
  const result = {
    status: response.statusCode,
    contentType,
    ...(response.headers.link && { link: response.headers.link }),
    ...(response.headers.etag && { etag: response.headers.etag }),
    ...(response.headers['x-next-page'] && { nextPage: response.headers['x-next-page'] }),
    ...(response.headers['retry-after'] && { retryAfter: response.headers['retry-after'] }),
    ...(truncated && { truncated: true }),
  };
  if (!bytes) return { ...result, body: null };
  let body;
  try {
    body = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks), { stream: truncated });
  } catch {
    return { ...result, binary: true, body: null };
  }
  if (!truncated && /[\/+](?:json)(?:;|$)/i.test(contentType ?? '')) {
    try {
      body = JSON.parse(body);
    } catch {
      // Keep an invalid JSON response inspectable as text.
    }
  }
  return { ...result, body };
}

export function createProxyClient({ port, token }) {
  const send = ({ method, path, accept = 'application/json', body }, signal) =>
    new Promise((resolve, reject) => {
      const req = request({
        hostname: '127.0.0.1',
        port,
        method,
        path,
        // Open a direct connection rather than let a global HTTP agent proxy it.
        agent: false,
        signal: AbortSignal.any([AbortSignal.timeout(30_000), ...(signal ? [signal] : [])]),
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: accept,
          ...(body !== undefined && {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(body),
          }),
        },
      }, response => void readResult(response).then(resolve, reject));
      req.on('error', reject);
      req.end(body);
    }).catch(() => {
      throw new Error('Could not reach GitHome Agent API. Check that the desktop app is running and the URL is current.');
    });

  return {
    connection: signal => send({ method: 'GET', path: '/v1/connection' }, signal),
    forward: (args, signal) => send(readRequest(args), signal),
  };
}
