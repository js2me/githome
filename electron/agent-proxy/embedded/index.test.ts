import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AiForgeAccess } from "../../../src/shared/lib/ai/types";
import { createEmbeddedForgeCaller, normalizeReviewCommentBody } from "./index";

const gitlab: AiForgeAccess = {
  connection: { id: "gl", provider: "gitlab", gitToken: "gl-pinned-credential", gitlabUrl: "https://gitlab.test/forge" },
  repository: "group/nested/app", projectId: 42, reviewNumber: 7, mode: "read",
};
const github: AiForgeAccess = {
  connection: { id: "gh", provider: "github", gitToken: "gh-pinned-credential" },
  repository: "group/app", mode: "read",
};
const bitbucket: AiForgeAccess = {
  connection: { id: "bb", provider: "bitbucket", gitToken: "bb-pinned-credential", email: "agent@example.test", workspace: "group" },
  repository: "group/app", mode: "read",
};
const signal = new AbortController().signal;

describe("scoped Forge API for an embedded Codex turn", () => {
  const backend = vi.fn<typeof fetch>();
  const caller = (access: AiForgeAccess, turnSignal?: AbortSignal) => {
    const run = createEmbeddedForgeCaller(access, turnSignal, backend)!;
    return (method: string, path: string, body?: unknown, callSignal = signal) => run({ method, path, body }, callSignal);
  };

  beforeEach(() => backend.mockReset().mockImplementation(async () => Response.json({ ok: true })));

  it("pins GitLab slug aliases to the numeric project, retaining the configured prefix and native query", async () => {
    const call = caller(gitlab);
    await expect(call("GET", "/api/v4/projects/group%2Fnested%2Fapp/merge_requests/7?render_html=false"))
      .resolves.toEqual({ success: true, message: '{"status":200,"body":{"ok":true}}' });
    expect(String(backend.mock.calls[0][0])).toBe("https://gitlab.test/forge/api/v4/projects/42/merge_requests/7?render_html=false");
    expect(new Headers(backend.mock.calls[0][1]?.headers).get("private-token")).toBe(gitlab.connection.gitToken);
    await expect(call("HEAD", "/api/v4/projects/42")).resolves.toMatchObject({ success: true });
    const fromSlug = caller({ ...gitlab, projectId: undefined });
    await expect(fromSlug("GET", "/api/v4/projects/group%2Fnested%2Fapp/issues")).resolves.toMatchObject({ success: true });
    await expect(fromSlug("GET", "/api/v4/projects/42/issues")).resolves.toMatchObject({ success: false });
    expect(String(backend.mock.calls[2][0])).toBe("https://gitlab.test/forge/api/v4/projects/group%2Fnested%2Fapp/issues");
  });

  it("scopes cloud repository paths to exactly their trusted provider and repository", async () => {
    await expect(caller(github)("GET", "/repos/GROUP/App/pulls?state=open")).resolves.toMatchObject({ success: true });
    await expect(caller(bitbucket)("GET", "/2.0/repositories/group/app/pipelines"))
      .resolves.toMatchObject({ success: true });
    expect(backend.mock.calls.map(([url]) => String(url))).toEqual([
      "https://api.github.com/repos/group/app/pulls?state=open",
      "https://api.bitbucket.org/2.0/repositories/group/app/pipelines",
    ]);
  });

  it.each([
    [gitlab, "/api/graphql?query=test"],
    [gitlab, "/api/v4/projects"],
    [gitlab, "/api/v4/projects/43/issues"],
    [gitlab, "/api/v4/projects/group%2Fnested%2Fother/issues"],
    [gitlab, "/api/v4/projects/42/issues?destination_project_id=43"],
    [gitlab, "/api/v4/projects/42/issues?page=1;project_id=43"],
    [gitlab, "/api/v4/projects/42/%76ariables"],
    [gitlab, "/api/v4/projects/42/pipelines/7/%2576ariables"],
    [github, "/graphql"],
    [github, "/user"],
    [github, "/repos/group/app2/pulls"],
    [github, "/repos/group/other/pulls"],
    [github, "/repos/other/app/pulls"],
    [github, "/repos/group/app/compare/main...foreign%3Abranch"],
    [github, "/repos/group/app/actions%2Fsecrets.json"],
    [github, "/repos/group/app/%2e%2e/other/issues"],
    [bitbucket, "https://api.bitbucket.org/2.0/repositories/group/app"],
    [bitbucket, "/2.0/repositories/other/app/pipelines"],
    [bitbucket, "/2.0/repositories/group/app/pipelines_config/variables"],
  ])("does not dispatch a forbidden route %#", async (access, path) => {
    await expect(caller(access)("GET", path)).resolves.toMatchObject({ success: false });
    expect(backend).not.toHaveBeenCalled();
  });

  it("allows deliberate ordinary repository writes only in write mode and does not silently retry", async () => {
    const notes = "/api/v4/projects/42/merge_requests/7/notes";
    await expect(caller(gitlab)("POST", notes, { body: "Is this export needed?" })).resolves.toMatchObject({ success: false });
    expect(backend).not.toHaveBeenCalled();

    const call = caller({ ...gitlab, mode: "write" });
    backend.mockResolvedValueOnce(Response.json({ id: 15 }, { status: 201 }));
    await expect(call("POST", notes, { body: "Is this export needed?" }))
      .resolves.toEqual({ success: true, message: '{"status":201,"body":{"id":15}}' });
    await expect(call("POST", notes, { body: "Is this export needed?" })).resolves.toMatchObject({ success: false });
    await expect(call("POST", "/api/v4/projects/42/pipeline", { ref: "main" })).resolves.toMatchObject({ success: true });
    await expect(call("POST", "/api/v4/projects/42/issues", { title: "Fixture issue" })).resolves.toMatchObject({ success: true });
    expect(backend).toHaveBeenCalledTimes(3);
    expect(Buffer.from(backend.mock.calls[0][1]?.body as ArrayBuffer).toString()).toBe('{"body":"Is this export needed?"}');
    expect(backend.mock.calls[0][1]?.redirect).toBe("manual");
  });

  it("uses the exact inline tool only for positioned writes in the current review", async () => {
    const call = createEmbeddedForgeCaller({ ...gitlab, mode: "write" }, undefined, backend, { exactInlineReview: 7 })!;
    const path = "/api/v4/projects/42/merge_requests/7/discussions";
    const position = { position_type: "text", new_line: 15 };
    for (const input of [
      { method: "POST", path, body: { body: "Exact comment", position } },
      { method: "POST", path: `${path}?position%5bnew_line%5d=15&body=Exact` },
      { method: "POST", path: "/api/v4/projects/group%2Fnested%2Fapp/merge_requests/07/discussions.json", body: { body: "Exact comment", position } },
    ]) {
      await expect(call(input, signal)).resolves.toMatchObject({ success: false, message: expect.stringContaining("publish_review_comment") });
    }
    expect(backend).not.toHaveBeenCalled();
    await expect(call({ method: "POST", path, body: { body: "General comment" } }, signal)).resolves.toMatchObject({ success: true });
    await expect(call({ method: "POST", path: path.replace("/7/", "/8/"), body: { body: "Other review", position } }, signal)).resolves.toMatchObject({ success: true });
    await expect(call({ method: "POST", path: "/api/v4/projects/42/issues", body: { title: "Ordinary work" } }, signal)).resolves.toMatchObject({ success: true });
    expect(backend).toHaveBeenCalledTimes(3);
  });

  it("shares normalized comment reservations across exact and generic API writes", async () => {
    const reserved = new Set([normalizeReviewCommentBody(" Exact comment\r\nsecond line ")]);
    const reserveReviewComment = (body: string) => !reserved.has(body) && Boolean(reserved.add(body));
    const call = createEmbeddedForgeCaller({ ...gitlab, mode: "write" }, undefined, backend, {
      exactInlineReview: 7, reserveReviewComment,
    })!;
    const path = "/api/v4/projects/42/merge_requests/7/notes";
    await expect(call({ method: "POST", path, body: { body: "Exact comment\nsecond line" } }, signal))
      .resolves.toMatchObject({ success: false, message: expect.stringContaining("already attempted") });
    await expect(call({ method: "POST", path: `${path}?body=Exact+comment%0Asecond+line` }, signal))
      .resolves.toMatchObject({ success: false, message: expect.stringContaining("already attempted") });
    await expect(call({ method: "POST", path: `${path}?body=Query`, body: { body: "Different payload" } }, signal))
      .resolves.toMatchObject({ success: false, message: expect.stringContaining("unambiguous") });
    expect(backend).not.toHaveBeenCalled();

    backend.mockRejectedValueOnce(new Error("Write outcome unknown"));
    await expect(call({ method: "POST", path, body: { body: "Held after failure" } }, signal))
      .resolves.toMatchObject({ success: false, message: expect.stringContaining("Could not confirm") });
    expect(reserved.has("Held after failure")).toBe(true);
    await expect(call({ method: "POST", path: path.replace("/notes", "/discussions"), body: { body: "Held after failure" } }, signal))
      .resolves.toMatchObject({ success: false, message: expect.stringContaining("already attempted") });
    expect(backend).toHaveBeenCalledTimes(1);
  });

  it.each([
    [gitlab, "DELETE", "/api/v4/projects/42", undefined],
    [gitlab, "PUT", "/api/v4/projects/42/", { path: "rename" }],
    [gitlab, "POST", "/api/v4/projects/42/archive", undefined],
    [gitlab, "POST", "/api/v4/projects/42/unarchive", undefined],
    [gitlab, "POST", "/api/v4/projects/42/issues/1/move", { to_project_id: 43 }],
    [gitlab, "POST", "/api/v4/projects/42/merge_requests", { target_project_id: 43 }],
    [gitlab, "POST", "/api/v4/projects/42/merge_requests/1/merge", { should_remove_source_branch: true }],
    [gitlab, "POST", "/api/v4/projects/42/merge_requests/1/notes", { body: "Looks good\r\n\t/merge" }],
    [gitlab, "POST", "/api/v4/projects/42/merge_requests/1/notes", { body: "Looks good\n/merge\0" }],
    [gitlab, "POST", "/api/v4/projects/42/issues?description=%2fclose", undefined],
    [github, "PATCH", "/repos/group/app", { name: "other" }],
    [github, "POST", "/repos/group/app/transfer", { new_owner: "outside" }],
    [github, "POST", "/repos/group/app/forks", undefined],
    [github, "POST", "/repos/group/app/pulls", { head: "outside:branch", base: "main" }],
    [bitbucket, "POST", "/2.0/repositories/group/app/pullrequests", { destination: { repository: { full_name: "outside/repo" } } }],
    [bitbucket, "POST", "/2.0/repositories/group/app/pipelines", { target: { ref_name: "main" }, private_token: "different-credential" }],
  ])("keeps native writes within review authority %#", async (access, method, path, body) => {
    await expect(caller({ ...access, mode: "write" })(method, path, body)).resolves.toMatchObject({ success: false });
    expect(backend).not.toHaveBeenCalled();
  });

  it("surfaces the real remote status and a scoped next page without disclosing credentials", async () => {
    backend.mockResolvedValueOnce(Response.json({
      error: "GitLab echoed gl-pinned-credential", project: { runners_token: "a generated secret" },
    }, { status: 403, headers: {
      link: '</forge/api/v4/projects/42/issues?page=2>; rel="next", <https://outside.test>; rel="last"',
      "set-cookie": "private=never-return", authorization: "private=never-return",
    } }));
    const error = await caller(gitlab)("GET", "/api/v4/projects/42/issues");
    expect(error.success).toBe(false);
    expect(JSON.parse(error.message)).toEqual({
      status: 403, nextPath: "/api/v4/projects/42/issues?page=2",
      body: { error: "GitLab echoed [redacted]", project: { runners_token: "[redacted]" } },
    });
    backend.mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "https://outside.test/private" } }));
    const redirect = await caller(gitlab)("GET", "/api/v4/projects/42/issues");
    expect(redirect).toEqual({ success: false, message: '{"status":302,"error":"Provider redirects are not followed."}' });
    expect(backend).toHaveBeenCalledTimes(2);
  });

  it("enforces tool-only headers, body bounds, call budget and aborts", async () => {
    const access = { ...gitlab, mode: "write" } as const;
    await expect(caller(access)("POST", "/api/v4/projects/42/issues", { title: "x".repeat(80_000) }))
      .resolves.toMatchObject({ success: false });
    expect(backend).not.toHaveBeenCalled();

    const controller = new AbortController();
    const call = caller(access, controller.signal);
    backend.mockImplementationOnce(async (_url, options) => new Promise((_resolve, reject) => {
      options?.signal?.addEventListener("abort", () => reject(options.signal?.reason), { once: true });
    }));
    const first = call("POST", "/api/v4/projects/42/issues", { title: "Cancelled fixture" });
    await vi.waitFor(() => expect(backend).toHaveBeenCalledTimes(1));
    controller.abort();
    await expect(first).resolves.toEqual({ success: false, message: "Could not confirm the Forge API write. Do not retry it automatically." });
    await expect(call("GET", "/api/v4/projects/42/issues")).resolves.toMatchObject({ success: false });

    const bodyReader = createEmbeddedForgeCaller(gitlab, undefined, backend)!;
    backend.mockResolvedValueOnce(new Response("X".repeat(70_000)));
    const read = await bodyReader({ method: "GET", path: "/api/v4/projects/42/issues", accept: "text/plain" }, signal);
    expect(read.success).toBe(true);
    expect(JSON.parse(read.message)).toMatchObject({ status: 200, bodyOmitted: expect.any(String) });
    expect(new Headers(backend.mock.calls.at(-1)?.[1]?.headers).get("accept")).toBe("text/plain");
    const many = caller(gitlab);
    for (let i = 0; i < 16; i++) await expect(many("GET", "/api/v4/projects/42/issues")).resolves.toMatchObject({ success: true });
    const calls = backend.mock.calls.length;
    await expect(many("GET", "/api/v4/projects/42/issues")).resolves.toMatchObject({ success: false });
    expect(backend).toHaveBeenCalledTimes(calls);
  });
});
