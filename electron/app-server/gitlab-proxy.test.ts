import { once } from "node:events";
import { createServer, type Server, type ServerResponse } from "node:http";
import { expect, it } from "vitest";
import { handleGitlabProxyRequest, proxyGitlabRequest } from "../gitlab-proxy";

async function listen(server: Server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing port");
  return new URL(`http://127.0.0.1:${address.port}/diffs`);
}

async function withProxy(check: (response: Response, upstream: ServerResponse) => Promise<void>) {
  const gitlab = createServer((_req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.write('[{"diff":');
  });
  const target = await listen(gitlab);
  const upstream = once(gitlab, "request");
  const proxy = createServer((req, res) => proxyGitlabRequest(req, res, target));
  try {
    const response = await fetch(await listen(proxy), { signal: AbortSignal.timeout(2000) });
    const [, serverResponse] = await upstream;
    await check(response, serverResponse);
  } finally {
    for (const server of [proxy, gitlab]) {
      server.close();
      server.closeAllConnections();
    }
  }
}

it("reports a dropped GitLab response to the renderer before its own timeout", async () => {
  await withProxy(async (response, upstream) => {
    upstream.destroy();
    await expect(response.json()).rejects.toMatchObject({ name: "TypeError" });
  });
});

it("stops an upstream download when the renderer leaves the review", async () => {
  await withProxy(async (response, upstream) => {
    await response.body?.cancel();
    await expect.poll(() => upstream.destroyed, { timeout: 1000 }).toBe(true);
  });
});

it("forwards credentials only in PRIVATE-TOKEN across the Vite and Electron proxy", async () => {
  const gitlab = createServer((req, res) => {
    res.end(JSON.stringify({
      method: req.method,
      url: req.url,
      token: req.headers["private-token"],
    }));
  });
  const upstream = await listen(gitlab);
  const proxy = createServer((req, res) => {
    if (!handleGitlabProxyRequest(req, res, req.url ?? "")) {
      res.writeHead(404).end();
    }
  });
  try {
    const base = await listen(proxy);
    for (const [method, path, expected = path] of [
      ["GET", "/gitlab/api/v4/projects/20/merge_requests/7/raw_diffs"],
      ["GET", "/group/sub/project/-/merge_requests/7/diffs.patch?diff_id=43&start_sha=a1b2c3d4"],
      ["GET", "/group/project/-/compare/main...branch?format=diff"],
      ["POST", "/api/graphql"],
      ["POST", "/api/v4/todos/42/mark_as_done"],
      ["GET", "/uploads/example.png"],
      ["GET", "/api/v4/projects?search=alpha%20beta&page=2"],
      ["GET", "/api/v4/projects?private_token=legacy&page=2", "/api/v4/projects?page=2"],
    ]) {
      const url = new URL(`/git-proxy/${upstream.host}${path}`, base);
      const response = await fetch(url, {
        method,
        headers: { "PRIVATE-TOKEN": "test+header", "X-Gitlab-Proxy-Protocol": "http" },
        signal: AbortSignal.timeout(5000),
      });
      expect(await response.json()).toEqual({ method, url: expected, token: "test+header" });
    }
  } finally {
    for (const server of [proxy, gitlab]) {
      server.close();
      server.closeAllConnections();
    }
  }
});
