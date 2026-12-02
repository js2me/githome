import { createServer } from "node:http";
import { describe, expect, it, vi } from "vitest";
import {
  AgentProxyUpstreamInputError,
  createAgentProxyUpstream,
} from "./upstream";

const origin = "https://forge.example";
const gitlab = { id: "gl", provider: "gitlab", gitToken: "gitlab-secret", gitlabUrl: origin } as const;
const github = { id: "gh", provider: "github", gitToken: "github-secret" } as const;
const bitbucket = {
  id: "bb", provider: "bitbucket", gitToken: "bitbucket-secret", email: "demo@example.test", workspace: "team",
} as const;

const signal = new AbortController().signal;
const mockFetch = () => vi.fn<typeof fetch>().mockResolvedValue(Response.json({ ok: true }));

describe("agent proxy native upstream", () => {
  it("pins cloud hosts and supports configured self-hosted GitLab paths", () => {
    const gl = createAgentProxyUpstream({ ...gitlab, gitlabUrl: "forge.example/gitlab/" })!;
    const gh = createAgentProxyUpstream(github)!;
    const bb = createAgentProxyUpstream(bitbucket)!;
    expect(gl.origin).toBe(origin);
    expect(gl.basePath).toBe("/gitlab");
    expect(gl.resolve("/api/v4/projects/team%2Fapp/merge_requests?labels=bug&search=foo%20bar")?.href)
      .toBe(`${origin}/gitlab/api/v4/projects/team%2Fapp/merge_requests?labels=bug&search=foo%20bar`);
    expect(gl.resolve("/api/graphql")?.href).toBe(`${origin}/gitlab/api/graphql`);
    expect(gh.resolve("/repos/team/app/pulls/5")?.href).toBe("https://api.github.com/repos/team/app/pulls/5");
    expect(gh.resolve("/graphql")?.href).toBe("https://api.github.com/graphql");
    expect(bb.resolve("/2.0/repositories/team/app?pagelen=30")?.href)
      .toBe("https://api.bitbucket.org/2.0/repositories/team/app?pagelen=30");

    expect(gl.resolve("/users/sign_in")).toBeNull();
    expect(gl.resolve("/api/v42/projects")).toBeNull();
    expect(gl.resolve("/api/graphql/extra")).toBeNull();
    expect(bb.resolve("/site/oauth2/access_token")).toBeNull();
    expect(bb.resolve("/2.0-escaped/repositories/team/app")).toBeNull();
    expect(bb.resolve("/2.0/user?jwt=other-account-token")).toBeNull();
    expect(bb.resolve("/2.0/user?%6awt=other-account-token")).toBeNull();
    expect(gh.resolve("/%67raphql?query=test")).toBeNull();
    expect(gh.resolve("/GraphQL/?query=test")).toBeNull();
    expect(gh.resolve("/graphql.json?query=test")).toBeNull();
    expect(gh.resolve("/%20graphql?query=test")).toBeNull();
    expect(gh.resolve("/graphql%20?query=test")).toBeNull();
  });

  it.each([
    "https://evil.example/api/v4/projects",
    "//evil.example/api/v4/projects",
    "/%2fevil.example/api/v4/projects",
    "/api/v4/projects/../../outside",
    "/api/v4/projects/%2e%2e/%2E%2E/outside",
    "/api/v4/projects/%252e%252e%252fescape",
    "/api/v4/projects/%2e%2e;ignored/escape",
    "/api/v4/projects/%5Cevil",
    "/api/v4/projects/%00",
    "/api/v4/projects#javascript:whatever",
    "/api/v4/projects?PRIVATE_TOKEN=attacker",
    "/api/v4/projects?access%5ftoken=attacker",
    "/api/v4/projects?job%255ftoken=attacker",
    "/api/v4/projects?sudo%5Buser%5D=other",
    "/api/v4/projects?foo=1;sudo=other",
    "/api/v4/projects?%5fmethod=DELETE",
  ])("rejects: %s", (path) => {
    expect(createAgentProxyUpstream(gitlab)?.resolve(path)).toBeNull();
  });

  it.each([
    "file:///tmp/gitlab",
    "ftp://forge.example",
    "https://user:password@forge.example",
    "https://forge.example?token=config",
    "https://forge.example/#config",
    "https://forge.example\\destination",
  ])("rejects invalid configured GitLab URL: %s", (gitlabUrl) => {
    expect(createAgentProxyUpstream({ ...gitlab, gitlabUrl })).toBeNull();
  });

  it("injects only the chosen connection credentials and permitted headers", async () => {
    const request = mockFetch();
    const incoming = {
      authorization: "Bearer attacker",
      "private-token": "attacker",
      host: "evil.example",
      cookie: "secret=attacker",
      sudo: "attacker",
      "x-http-method-override": "DELETE",
      accept: "text/plain",
      range: "bytes=0-100",
      "if-none-match": "etag",
      "x-github-api-version": "2022-11-28",
    };
    for (const [connection, path] of [
      [gitlab, "/api/v4/projects"],
      [github, "/user"],
      [bitbucket, "/2.0/user"],
    ] as const) {
      await createAgentProxyUpstream(connection, request)?.forward({
        method: "GET", path, headers: incoming, signal,
      });
    }
    const [gl, gh, bb] = request.mock.calls.map(([url, info]) => {
      expect(url).toBeInstanceOf(URL);
      expect(info).toMatchObject({ method: "GET", redirect: "manual", signal });
      const headers = new Headers(info?.headers);
      expect(headers.get("accept")).toBe("text/plain");
      expect(headers.get("range")).toBe("bytes=0-100");
      expect(headers.get("if-none-match")).toBe("etag");
      expect(headers.get("user-agent")).toBe("GitHome-Agent-Proxy");
      for (const key of ["host", "cookie", "sudo", "x-http-method-override"]) {
        expect(headers.has(key)).toBe(false);
      }
      expect(String(url)).not.toContain("secret");
      return headers;
    });
    expect(gl.get("private-token")).toBe("gitlab-secret");
    expect(gl.has("authorization")).toBe(false);
    expect(gl.has("x-github-api-version")).toBe(false);
    expect(gh.get("authorization")).toBe("Bearer github-secret");
    expect(gh.get("x-github-api-version")).toBe("2022-11-28");
    expect(gh.has("private-token")).toBe(false);
    expect(bb.get("authorization")).toBe(`Basic ${btoa("demo@example.test:bitbucket-secret")}`);
    expect(bb.has("private-token")).toBe(false);
  });

  it("refuses credentials in parsed GitLab request bodies before fetching", async () => {
    const request = mockFetch();
    const upstream = createAgentProxyUpstream(gitlab, request)!;
    const multipart = new FormData();
    multipart.set("Sudo", "another-account");
    const form = new Response(multipart);
    for (const [type, body] of [
      ["application/json", new TextEncoder().encode('{"sudo":"another-account"}').buffer],
      ["text/x-json", new TextEncoder().encode('{"private_token":"caller-token"}').buffer],
      ["application/x-www-form-urlencoded", new TextEncoder().encode("value=1;job_token=override").buffer],
      [form.headers.get("content-type")!, await form.arrayBuffer()],
      ["application/xml", new TextEncoder().encode("<sudo>another-account</sudo>").buffer],
    ] as const) {
      await expect(upstream.forward({
        method: "POST", path: "/api/v4/projects", headers: { "content-type": type }, body, signal,
      })).rejects.toBeInstanceOf(AgentProxyUpstreamInputError);
    }
    expect(request).not.toHaveBeenCalled();
  });

  it("passes a valid JSON or binary request body through unchanged", async () => {
    const request = mockFetch();
    const upstream = createAgentProxyUpstream(gitlab, request)!;
    const json = new TextEncoder().encode('{"body":"What about `sudo`?"}').buffer;
    await upstream.forward({
      method: "POST", path: "/api/v4/projects/1/merge_requests/2/notes",
      headers: { "content-type": "application/json" }, body: json, signal,
    });
    const binary = new Uint8Array([42, 0, 43]).buffer;
    await upstream.forward({
      method: "PUT", path: "/api/v4/projects/1/packages/generic/sample/1.0/file.bin",
      headers: { "content-type": "application/octet-stream" }, body: binary, signal,
    });
    expect(request.mock.calls[0][1]?.body).toBe(json);
    expect(request.mock.calls[1][1]?.body).toBe(binary);
  });

  it("does not fetch when already aborted", async () => {
    const request = mockFetch();
    const controller = new AbortController();
    controller.abort();
    await expect(createAgentProxyUpstream(gitlab, request)?.forward({
      method: "GET", path: "/api/v4/projects", signal: controller.signal,
    })).rejects.toMatchObject({ name: "AbortError" });
    expect(request).not.toHaveBeenCalled();
  });

  it("does not follow redirects, even on the configured GitLab host", async () => {
    const calls: string[] = [];
    const server = createServer((req, res) => {
      calls.push(req.url ?? "");
      if (req.url === "/api/v4/projects") res.writeHead(302, { location: "/outside" }).end();
      else res.writeHead(200).end("outside the API");
    });
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    try {
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("Missing server address");
      const upstream = createAgentProxyUpstream({ ...gitlab, gitlabUrl: `http://127.0.0.1:${address.port}` })!;
      const response = await upstream.forward({ method: "GET", path: "/api/v4/projects", signal });
      expect(response.status).toBe(302);
      expect(calls).toEqual(["/api/v4/projects"]);
    } finally {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      });
    }
  });
});
