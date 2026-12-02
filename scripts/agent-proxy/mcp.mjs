import { Buffer } from 'node:buffer';
import { createInterface } from 'node:readline';
import { stdin, stdout, stderr, env } from 'node:process';
import { createProxyClient, readProxyCredentials } from './proxy-client.mjs';

const protocolVersions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const tools = [
  {
    name: 'forge_connection',
    description: 'Get the GitHome connection provider and its granted access mode. No provider credentials are returned.',
    inputSchema: { type: 'object', additionalProperties: false },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'forge_request',
    description: 'Call a provider-native GitLab, GitHub, or Bitbucket API through the selected GitHome connection. Use an origin-relative API path, including the query string. Write methods require a write grant and can change the remote service.',
    inputSchema: {
      type: 'object',
      properties: {
        method: { type: 'string', enum: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'] },
        path: { type: 'string', description: 'For example /api/v4/projects?membership=true or /repos/owner/repo/pulls.' },
        body: { description: 'Optional JSON request body for a write method.' },
        accept: { type: 'string', description: 'Optional Accept header. Defaults to application/json.' },
      },
      required: ['method', 'path'],
      additionalProperties: false,
    },
  },
];

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const validId = id => typeof id === 'string' || Number.isSafeInteger(id);
const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
const error = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
const toolResult = (body, isError = false) => ({
  content: [{ type: 'text', text: JSON.stringify(body) }],
  ...(isError && { isError: true }),
});

function createSession(client) {
  const running = new Map();
  let initialized = false;
  let negotiated = false;
  return async signal => {
    if (!isRecord(signal) || signal.jsonrpc !== '2.0' || typeof signal.method !== 'string' ||
        (Object.hasOwn(signal, 'id') && !validId(signal.id))) {
      return error(null, -32600, 'Invalid Request');
    }
    const { method, id, params } = signal;
    if (id === undefined) {
      if (method === 'notifications/initialized' && negotiated) initialized = true;
      if (method === 'notifications/cancelled' && isRecord(params)) {
        running.get(params.requestId)?.abort();
      }
      return;
    }
    if (method === 'ping') return ok(id, {});
    if (method === 'initialize') {
      if (negotiated || !isRecord(params) || typeof params.protocolVersion !== 'string') {
        return error(id, -32602, 'Invalid initialization parameters');
      }
      negotiated = true;
      return ok(id, {
        protocolVersion: protocolVersions.includes(params.protocolVersion)
          ? params.protocolVersion : protocolVersions[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'githome-agent-proxy', version: '1.0.0' },
      });
    }
    if (!initialized) return error(id, -32000, 'Server not initialized');
    if (method === 'tools/list') return ok(id, { tools });
    if (method !== 'tools/call') return error(id, -32601, 'Method not found');
    if (!isRecord(params) || !tools.some(tool => tool.name === params.name) ||
        (params.arguments !== undefined && !isRecord(params.arguments))) {
      return error(id, -32602, 'Unknown tool or invalid arguments');
    }
    if (running.has(id)) return error(id, -32600, 'Request ID is already in use');
    const controller = new AbortController();
    running.set(id, controller);
    try {
      const args = params.arguments ?? {};
      let response;
      if (params.name === 'forge_connection') {
        if (Object.keys(args).length) throw new Error('forge_connection takes no arguments.');
        response = await client.connection(controller.signal);
      } else {
        response = await client.forward(args, controller.signal);
      }
      return ok(id, toolResult(response, response.status < 200 || response.status >= 300));
    } catch (cause) {
      if (!controller.signal.aborted) return ok(id, toolResult({ error: cause.message }, true));
    } finally {
      running.delete(id);
    }
  };
}

async function run() {
  const credentials = readProxyCredentials(env);
  const handle = createSession(createProxyClient(credentials));
  const pending = new Set();
  const input = createInterface({ input: stdin, crlfDelay: Infinity, terminal: false });
  const writeMessage = message => {
    if (message) stdout.write(`${JSON.stringify(message)}\n`);
  };
  for await (const line of input) {
    if (!line.trim()) continue;
    let message;
    try {
      if (Buffer.byteLength(line) > 1024 * 1024) throw new Error('Request too large');
      message = JSON.parse(line);
    } catch {
      writeMessage(error(null, -32700, 'Parse error'));
      continue;
    }
    const dispatch = handle(message).then(writeMessage, () => {
      writeMessage(error(null, -32603, 'Internal error'));
    });
    pending.add(dispatch);
    void dispatch.finally(() => pending.delete(dispatch));
  }
  await Promise.all(pending);
}

try {
  await run();
} catch {
  stderr.write('GitHome Agent Proxy MCP could not start. Set GITHOME_AGENT_PROXY_URL and GITHOME_AGENT_PROXY_TOKEN from GitHome settings.\n');
  process.exitCode = 1;
}
