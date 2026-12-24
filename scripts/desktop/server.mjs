import { createReadStream, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fixture } from '../browser/review-perf.mjs';
import { host, mockGitlab, start } from '../demo/navigation/fixture.mjs';

const cases = {
  255: fixture(255),
  1000: fixture(1000, 500),
  5000: fixture(5000),
  lines: fixture(2, 0, 2, 5000),
};
const connection = {
  id: 'bench',
  provider: 'gitlab',
  gitlabUrl: `https://${host}`,
  gitToken: 'demo',
};
const storage = JSON.stringify({
  activeId: connection.id,
  items: [connection],
});
const probe = readFileSync(new URL('probe.js', import.meta.url), 'utf8');
const html = readFileSync('experiments/wails/dist/index.html', 'utf8');

function serveAsset(path, res) {
  if (!/^\/(assets|file-icons)\/[\w.-]+$/.test(path))
    return res.writeHead(404).end();
  const types = {
    js: 'text/javascript',
    css: 'text/css',
    woff2: 'font/woff2',
    svg: 'image/svg+xml',
    wasm: 'application/wasm',
    png: 'image/png',
  };
  res.setHeader(
    'Content-Type',
    types[path.split('.').pop()] ?? 'application/octet-stream',
  );
  createReadStream(`experiments/wails/dist${path}`)
    .on('error', () => res.writeHead(404).end())
    .pipe(res);
}

async function readMeasurement(req, res, port) {
  if (
    req.method !== 'POST' ||
    req.headers.origin !== `http://127.0.0.1:${port}`
  ) {
    res.writeHead(403).end();
    return;
  }
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 16384) {
      res.writeHead(413).end();
      return;
    }
  }
  try {
    const data = JSON.parse(body);
    res.end();
    return data;
  } catch {
    res.writeHead(400).end();
  }
}

export async function serve(scenario, receive) {
  const { files, discussions } = cases[scenario];
  const delivered = new Set();
  const index = html.replace(
    '<head>',
    () => `<head><script>
    history.replaceState(null, '', ${JSON.stringify(start)});
    localStorage.setItem('githome:connections', ${JSON.stringify(storage)});
    localStorage.setItem('githome.language', 'ru');
    const scenario = '${scenario}';
    const mockHost = '${host}';
    ${probe}
    </script>`,
  );
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const path = url.pathname;
    if (path === '/')
      return res
        .writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        .end(index);
    if (path === '/measure') {
      const data = await readMeasurement(req, res, server.address().port);
      if (!data) return;
      if (data.metrics && delivered.size !== discussions.length)
        data.failure = 'Missing discussions';
      receive(data);
      return;
    }
    if (path.startsWith(`/git-proxy/${host}/`)) {
      const json = (data) =>
        res
          .writeHead(200, { 'Content-Type': 'application/json' })
          .end(JSON.stringify(data));
      if (path.endsWith('/diffs_batch.json'))
        return json({ diff_files: files });
      if (path.endsWith('/diffs')) return json(files);
      if (path.endsWith('/discussions')) {
        const page = Number(url.searchParams.get('page') || 1);
        const size = Number(url.searchParams.get('per_page') || 100);
        const batch = discussions.slice((page - 1) * size, page * size);
        for (const item of batch) delivered.add(item.id);
        return json(batch);
      }
      return mockGitlab(req, res, url);
    }
    serveAsset(path, res);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}
