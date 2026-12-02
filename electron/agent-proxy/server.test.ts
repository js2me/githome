import { request } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ForgeConnection } from "../../src/shared/api/forge/connection";
import type { AgentProxyCredential } from "../../src/shared/lib/agent-proxy/types";
import { AgentProxyRegistry } from "./registry";
import { AgentProxyServer } from "./server";
import { createAgentProxyUpstream } from "./upstream";

const gitlab = {
  id: "work-gitlab", gitlabUrl: "https://gitlab.example.test/forge",
  gitToken: "gitlab-fixture-secret", credentialsRevision: "original",
} satisfies ForgeConnection;
const github = {
  id: "personal-github", provider: "github", gitToken: "github-fixture-secret",
} satisfies ForgeConnection;
const bitbucket = {
  id: "work-bitbucket", provider: "bitbucket", email: "agent@example.test",
  workspace: "example", gitToken: "bitbucket-fixture-secret",
} satisfies ForgeConnection;

const connectionUrl = (grant: AgentProxyCredential) => new URL("/v1/connection", grant.grant.baseUrl);

const call = (credential: AgentProxyCredential, path: string, init?: RequestInit) => {
  const headers = new Headers(init?.headers);
  headers.set("authorization", `Bearer ${credential.token}`);
  return fetch(credential.grant.baseUrl + path, { ...init, headers });
};

const spoofHost = ({ grant, token }: AgentProxyCredential) => new Promise<number | undefined>((resolve, reject) => {
  const req = request(new URL(grant.baseUrl + "/api/v4/projects"), {
    headers: { host: "rebinding.example.test", authorization: `Bearer ${token}` },
  }, (response) => {
    response.resume();
    resolve(response.statusCode);
  });
  req.on("error", reject);
  req.end();
});

describe("GitHome Agent API loopback", () => {
  let app: AgentProxyServer;
  const backend = vi.fn<typeof fetch>();

  beforeEach(() => {
    backend.mockReset().mockImplementation(async () => Response.json({ ok: true }));
    app = new AgentProxyServer(new AgentProxyRegistry((connection) => createAgentProxyUpstream(connection, backend)));
  });

  afterEach(() => app.close());

  it("requires a local bearer and rejects browser and rebound hosts without contacting a provider", async () => {
    const credential = await app.create(gitlab, "read");
    const url = connectionUrl(credential);
    expect(url.hostname).toBe("127.0.0.1");
    expect((await fetch(url)).status).toBe(401);
    expect((await fetch(url, { headers: { authorization: `Bearer ${gitlab.gitToken}` } })).status).toBe(401);
    expect((await call(credential, "/api/v4/projects", { headers: { origin: "https://external.example.test" } })).status).toBe(403);
    expect(await spoofHost(credential)).toBe(403);

    const metadata = await fetch(url, { headers: { authorization: `bearer ${credential.token}` } });
    expect(await metadata.json()).toEqual(credential.grant);
    expect(JSON.stringify(app.registry.list())).not.toContain(credential.token);
    expect(JSON.stringify(app.registry.list())).not.toContain(gitlab.gitToken);
    expect(backend).not.toHaveBeenCalled();
  });

  it("routes three provider grants independently and only injects upstream account authentication", async () => {
    const [lab, hub, bucket] = await Promise.all([
      app.create(gitlab, "read"), app.create(github, "read"), app.create(bitbucket, "read"),
    ]);
    expect(hub.grant.baseUrl).toBe(lab.grant.baseUrl);
    expect((await call(lab, "/api/v4/projects?membership=true", { headers: {
      accept: "application/json", "private-token": "forged", cookie: "session=evil", sudo: "root",
    } })).status).toBe(200);
    expect((await call(hub, "/repos/example/repository/pulls")).status).toBe(200);
    expect((await call(bucket, "/2.0/repositories/example")).status).toBe(200);
    expect(backend.mock.calls.map(([url]) => String(url))).toEqual([
      "https://gitlab.example.test/forge/api/v4/projects?membership=true",
      "https://api.github.com/repos/example/repository/pulls",
      "https://api.bitbucket.org/2.0/repositories/example",
    ]);
    const [labHeaders, hubHeaders, bucketHeaders] = backend.mock.calls.map(([, init]) => new Headers(init?.headers));
    expect(labHeaders.get("private-token")).toBe(gitlab.gitToken);
    expect(labHeaders.get("authorization")).toBeNull();
    expect(labHeaders.get("cookie")).toBeNull();
    expect(labHeaders.get("sudo")).toBeNull();
    expect(hubHeaders.get("authorization")).toBe(`Bearer ${github.gitToken}`);
    expect(bucketHeaders.get("authorization")).toBe(`Basic ${Buffer.from(`${bitbucket.email}:${bitbucket.gitToken}`).toString("base64")}`);
    expect((await call(lab, "/api/v4/projects?private_token=forged")).status).toBe(400);
    expect((await call(bucket, "/admin")).status).toBe(400);
    expect(backend).toHaveBeenCalledTimes(3);
  });

  it("blocks mutations and GraphQL on read keys and passes a write payload with upstream status", async () => {
    const read = await app.create(github, "read");
    const write = await app.create(github, "write");
    const body = JSON.stringify({ body: "Review comment fixture" });
    const mutation = { method: "POST", body, headers: { "content-type": "application/json" } };
    expect((await call(read, "/repos/example/repository/issues/5/comments", mutation)).status).toBe(403);
    expect((await call(read, "/graphql?query=mutation%20%7Bx%7D")).status).toBe(403);
    expect((await call(read, "/%67raphql?query=mutation%20%7Bx%7D")).status).toBe(400);
    expect(backend).not.toHaveBeenCalled();
    backend.mockResolvedValueOnce(Response.json({ id: 123 }, { status: 201 }));
    const result = await call(write, "/repos/example/repository/issues/5/comments", mutation);
    expect(result.status).toBe(201);
    expect(await result.json()).toEqual({ id: 123 });
    const request = backend.mock.calls[0][1];
    expect(request?.method).toBe("POST");
    expect(Buffer.from(request?.body as ArrayBuffer).toString()).toBe(body);
  });

  it("filters response headers and rewrites only same-account pagination without following redirects", async () => {
    const credential = await app.create(gitlab, "read");
    backend.mockResolvedValueOnce(Response.json([], { status: 429, headers: {
      link: '<https://gitlab.example.test/forge/api/v4/projects?page=2>; rel="next", <https://other.example.test/api/v4/projects?page=3>; rel="last"',
      "retry-after": "3", "set-cookie": "session=upstream", "access-control-allow-origin": "*",
    } }));
    const page = await call(credential, "/api/v4/projects");
    expect(page.status).toBe(429);
    expect(page.headers.get("link")).toBe(`<${credential.grant.baseUrl}/api/v4/projects?page=2>; rel="next"`);
    expect(page.headers.get("retry-after")).toBe("3");
    expect(page.headers.get("set-cookie")).toBeNull();
    expect(page.headers.get("access-control-allow-origin")).toBeNull();
    backend.mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "https://other.example.test/" } }));
    const redirect = await call(credential, "/api/v4/projects");
    expect(redirect.status).toBe(502);
    expect(await redirect.json()).toEqual({ error: "upstream_redirect_blocked" });
    expect(redirect.headers.get("location")).toBeNull();
    expect(backend).toHaveBeenCalledTimes(2);
    expect(backend.mock.calls.at(-1)?.[1]?.redirect).toBe("manual");
  });

  it("revokes grants on credential edits or removal, including in-flight requests", async () => {
    app.registry.syncConnections([gitlab, github]);
    const lab = await app.create(gitlab, "read");
    const hub = await app.create(github, "read");
    let started!: () => void;
    const inFlight = new Promise<void>((resolve) => { started = resolve; });
    backend.mockImplementationOnce(async (_url, init) => new Promise<Response>((_, reject) => {
      init?.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true });
      started();
    }));
    const pending = call(lab, "/api/v4/projects");
    await inFlight;
    app.registry.syncConnections([{ id: gitlab.id, credentialsRevision: "rotated" }, github]);
    expect((await pending).status).toBe(401);
    expect((await call(lab, "/api/v4/projects")).status).toBe(401);
    expect((await call(hub, "/repos/example/repository/pulls")).status).toBe(200);
    await expect(app.create(gitlab, "read")).rejects.toThrow("connection has changed");
    app.registry.syncConnections([]);
    expect((await call(hub, "/repos/example/repository/pulls")).status).toBe(401);
    expect(app.registry.list()).toEqual([]);
  });

  it("closes a partial upload when its token is revoked without dispatching a write", async () => {
    const credential = await app.create(gitlab, "write");
    const authorization = `Bearer ${credential.token}`;
    const upload = request(new URL(credential.grant.baseUrl + "/api/v4/projects"), {
      method: "POST",
      headers: { authorization, "content-type": "application/json", "content-length": "1000" },
    });
    const ended = new Promise<void>((resolve) => {
      upload.once("error", () => {});
      upload.once("close", resolve);
    });
    upload.write("{");
    await vi.waitFor(() => expect(app.registry.authenticate(authorization)?.activeRequests).toBe(1));
    app.registry.revoke(credential.grant.id);
    await ended;
    expect(backend).not.toHaveBeenCalled();
    expect((await call(credential, "/api/v4/projects")).status).toBe(401);
  });
});
