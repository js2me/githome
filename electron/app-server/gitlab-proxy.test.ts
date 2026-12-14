import { once } from "node:events";
import { createServer, type Server, type ServerResponse } from "node:http";
import { expect, it } from "vitest";
import { proxyGitlabRequest } from "../gitlab-proxy";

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
