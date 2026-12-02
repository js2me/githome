import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./mcp.mjs', import.meta.url));
const token = 'githome_test_token_xxxxxxxxxxxxxxxxx';
const metadata = { id: 'grant', connectionId: 'github', provider: 'github', label: 'GitHub', mode: 'write' };

async function setup(t) {
  const requests = [];
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    requests.push({
      url: req.url, method: req.method, authorization: req.headers.authorization,
      accept: req.headers.accept, body: Buffer.concat(chunks).toString('utf8'),
    });
    if (req.url === '/v1/upstream/oversized') {
      res.writeHead(200, { 'Content-Type': 'text/plain' }).end('x'.repeat(200 * 1024));
      return;
    }
    if (req.url === '/v1/upstream/redirect') {
      res.writeHead(302, { Location: '/outside' }).end();
      return;
    }
    res.writeHead(req.method === 'POST' ? 201 : 200, {
      'Content-Type': 'application/json',
      Link: '</v1/upstream/repos/o/r/pulls?page=2>; rel="next"',
      ETag: '"fixture"',
      'X-Next-Page': '2',
      'Retry-After': '15',
    });
    res.end(JSON.stringify(req.url === '/v1/connection' ? metadata : { ok: true }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const child = spawn(process.execPath, [script], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: {
      ...process.env,
      GITHOME_AGENT_PROXY_URL: `http://127.0.0.1:${server.address().port}/v1/upstream`,
      GITHOME_AGENT_PROXY_TOKEN: token,
    },
  });
  const exited = once(child, 'exit');
  t.after(async () => {
    child.stdin.end();
    assert.deepEqual(await exited, [0, null]);
    await new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
  });
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity })[Symbol.asyncIterator]();
  let id = 0;
  const notify = (method, params) => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method, params })}\n`);
  const request = async (method, params) => {
    const wantedId = ++id;
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: wantedId, method, params })}\n`);
    const next = await lines.next();
    assert.equal(next.done, false);
    const reply = JSON.parse(next.value);
    assert.equal(reply.id, wantedId);
    return reply;
  };
  const initialized = await request('initialize', {
    protocolVersion: '2025-06-18', clientInfo: { name: 'test', version: '1.0.0' }, capabilities: {},
  });
  assert.equal(initialized.result.protocolVersion, '2025-06-18');
  assert.deepEqual(initialized.result.capabilities, { tools: {} });
  notify('notifications/initialized');
  const call = (name, args) => request('tools/call', { name, arguments: args });
  return { call, request, requests };
}

const output = reply => JSON.parse(reply.result.content[0].text);

test('MCP tools discover the connection and forward a native API request', { timeout: 10_000 }, async t => {
  const { call, request, requests } = await setup(t);
  assert.deepEqual((await request('ping')).result, {});
  assert.deepEqual((await request('tools/list')).result.tools.map(tool => tool.name), ['forge_connection', 'forge_request']);
  assert.deepEqual(output(await call('forge_connection')).body, metadata);
  const post = output(await call('forge_request', {
    method: 'POST', path: '/repos/o/r/issues/1/comments?test=1', body: { body: 'fixture' },
  }));
  assert.equal(post.status, 201);
  assert.equal(post.body.ok, true);
  assert.equal(post.etag, '"fixture"');
  assert.equal(post.nextPage, '2');
  assert.equal(post.retryAfter, '15');
  assert.match(post.link, /rel="next"/);
  assert.deepEqual(requests, [
    { url: '/v1/connection', method: 'GET', authorization: `Bearer ${token}`, accept: 'application/json', body: '' },
    { url: '/v1/upstream/repos/o/r/issues/1/comments?test=1', method: 'POST', authorization: `Bearer ${token}`, accept: 'application/json', body: '{"body":"fixture"}' },
  ]);
});

test('requests reject absolute and traversal paths, never follow redirects, and cap oversized responses', { timeout: 10_000 }, async t => {
  const { call, requests } = await setup(t);
  for (const path of ['https://api.github.com/user', '//example.org/user', '/%2e%2e/connection']) {
    const invalid = await call('forge_request', { method: 'GET', path });
    assert.equal(invalid.result.isError, true);
  }
  assert.equal(requests.length, 0);
  const redirect = await call('forge_request', { method: 'GET', path: '/redirect' });
  assert.equal(redirect.result.isError, true);
  assert.equal(output(redirect).status, 302);
  assert.deepEqual(requests.map(({ url }) => url), ['/v1/upstream/redirect']);
  const oversized = output(await call('forge_request', { method: 'GET', path: '/oversized', accept: 'text/plain' }));
  assert.equal(oversized.truncated, true);
  assert.equal(oversized.body.length, 64 * 1024);
  assert.equal(requests.at(-1).accept, 'text/plain');
});

test('credentials are never logged when config is invalid', { timeout: 10_000 }, async () => {
  const child = spawn(process.execPath, [script], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GITHOME_AGENT_PROXY_URL: 'http://example.org:8080/v1/upstream', GITHOME_AGENT_PROXY_TOKEN: token },
  });
  let stderr = '';
  let stdout = '';
  child.stderr.on('data', chunk => { stderr += chunk; });
  child.stdout.on('data', chunk => { stdout += chunk; });
  assert.deepEqual(await once(child, 'close'), [1, null]);
  assert.equal(stdout, '');
  assert.match(stderr, /GITHOME_AGENT_PROXY_URL/);
  assert.equal(stderr.includes(token), false);
  assert.equal(stderr.includes('example.org'), false);
});
