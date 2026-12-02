import { Buffer } from "node:buffer";
import { CLOUD_API } from "../../src/shared/api/forge/cloud-origins";
import type { ForgeConnection } from "../../src/shared/api/forge/connection";
import type { ForgeProvider } from "../../src/shared/api/forge/contracts";
import { normalizeGitlabBaseUrl } from "../../src/shared/lib/gitlab/links/gitlab-url";

export interface AgentProxyRequest {
  method: string;
  path: string;
  headers?: HeadersInit;
  body?: ArrayBuffer;
  signal: AbortSignal;
}

export interface AgentProxyUpstream {
  provider: ForgeProvider;
  origin: string;
  basePath: string;
  resolve(path: string): URL | null;
  forward(request: AgentProxyRequest): Promise<Response>;
}

export class AgentProxyUpstreamInputError extends Error {}

const methods = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"]);
const forwardedHeaders = [
  "accept",
  "content-type",
  "if-match",
  "if-modified-since",
  "if-none-match",
  "if-unmodified-since",
  "range",
] as const;
const blockedParameters = new Set([
  "_method",
  "access_token",
  "authorization",
  "client_secret",
  "deploy_token",
  "impersonation_token",
  "job_token",
  "jwt",
  "oauth_token",
  "private_token",
  "sudo",
  "token",
  "x_http_method_override",
]);
const rawBodyTypes = new Set([
  "application/octet-stream",
  "application/gzip",
  "application/x-gzip",
  "application/zip",
  "application/x-tar",
  "text/plain",
  "text/csv",
]);

// Recognize escaped slashes for GitLab project/file IDs without permitting
// encoded dot segments, backslashes or multiple decoding to escape a base path.
function unwindPath(pathname: string): string | null {
  let value = pathname;
  for (let i = 0; i < 8; i++) {
    if (/[\\\x00-\x1f\x7f]/.test(value) || /(?:^|\/)\.{1,2}(?=[/;?#]|$)/.test(value)) return null;
    const decoded = value.replace(/%([\da-f]{2})/gi, (_, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    );
    if (decoded === value) return value;
    value = decoded;
  }
  return null;
}

function hasBlockedParameter(keys: Iterable<string>): boolean {
  for (const key of keys) {
    const decoded = unwindPath(key);
    if (decoded === null) return true;
    const root = decoded.split("[", 1)[0].trim().toLowerCase().replaceAll("-", "_");
    if (blockedParameters.has(root)) return true;
  }
  return false;
}

function apiPath(provider: ForgeProvider, path: string, decoded: string): boolean {
  switch (provider) {
    case "gitlab":
      return path === "/api/graphql" || path === "/api/v4" || path.startsWith("/api/v4/");
    case "bitbucket":
      return path === "/2.0" || path.startsWith(CLOUD_API.bitbucket.prefix);
    case "github":
      // Keep GraphQL in canonical form so the outer read grant can block it
      // without an encoded or case-variant alias reaching the provider.
      return path === "/graphql" || !/^\/+\s*graphql/i.test(decoded);
  }
}

// Rack versions differ on whether semicolons are accepted as separators.
const getFormKeys = (value: string) => new URLSearchParams(value.replaceAll(";", "&")).keys();

async function validateBody(body: ArrayBuffer, contentType: string | null) {
  const mime = contentType?.split(";", 1)[0].trim().toLowerCase();
  if (!mime || !/^[a-z\d!#$&^_.+-]+\/[a-z\d!#$&^_.+-]+$/.test(mime) || contentType?.includes(","))
    throw new AgentProxyUpstreamInputError("A valid Content-Type is required for the request body.");

  let keys: Iterable<string> = [];
  try {
    if (mime === "application/json" || mime === "application/jsonrequest" ||
      mime === "text/json" || mime === "text/x-json" || mime.endsWith("+json")) {
      const value: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
      if (value && typeof value === "object" && !Array.isArray(value)) keys = Object.keys(value);
    } else if (mime === "application/x-www-form-urlencoded") {
      keys = getFormKeys(new TextDecoder("utf-8", { fatal: true }).decode(body));
    } else if (mime === "multipart/form-data" && contentType) {
      keys = (await new Response(body, { headers: { "content-type": contentType } }).formData()).keys();
    } else if (!rawBodyTypes.has(mime)) {
      throw new AgentProxyUpstreamInputError("Unsupported request body Content-Type.");
    }
  } catch (error) {
    if (error instanceof AgentProxyUpstreamInputError) throw error;
    throw new AgentProxyUpstreamInputError("The request body does not match its Content-Type.");
  }
  if (hasBlockedParameter(keys))
    throw new AgentProxyUpstreamInputError("Provider authentication parameters are not allowed.");
}

export function createAgentProxyUpstream(
  connection: ForgeConnection,
  fetchUpstream: typeof fetch = fetch,
): AgentProxyUpstream | null {
  const provider = connection.provider ?? "gitlab";
  const token = connection.gitToken?.trim();
  if (!token || !/^[\x21-\x7e]{1,8192}$/.test(token)) return null;

  let origin: string;
  let basePath = "";
  let auth: readonly [string, string];
  switch (provider) {
    case "gitlab": {
      const rawUrl = connection.gitlabUrl?.trim();
      if (!rawUrl || /[\\?#\x00-\x20\x7f]/.test(rawUrl) ||
        (/^[a-z][\w+.-]*:\/\//i.test(rawUrl) && !/^https?:\/\//i.test(rawUrl))) return null;
      const base = normalizeGitlabBaseUrl(rawUrl);
      if (!URL.canParse(base)) return null;
      const url = new URL(base);
      if (url.username || url.password || url.search || url.hash || !unwindPath(url.pathname)) return null;
      origin = url.origin;
      basePath = url.pathname.replace(/\/+$/, "");
      auth = ["private-token", token];
      break;
    }
    case "github":
      origin = CLOUD_API.github.origin;
      auth = ["authorization", `Bearer ${token}`];
      break;
    case "bitbucket": {
      const email = connection.email?.trim();
      if (!email || !/^[^\s:@\x00-\x1f\x7f]+@[^\s:@\x00-\x1f\x7f]+$/.test(email)) return null;
      origin = CLOUD_API.bitbucket.origin;
      auth = ["authorization", `Basic ${Buffer.from(`${email}:${token}`, "utf8").toString("base64")}`];
      break;
    }
    default:
      return null;
  }

  const resolve = (path: string): URL | null => {
    if (typeof path !== "string" || path.length > 16_384 || !path.startsWith("/") ||
      path.startsWith("//") || /[\\#\x00-\x20\x7f-\uffff]/.test(path)) return null;
    const pathname = path.split("?", 1)[0];
    const decoded = unwindPath(pathname);
    if (!decoded || decoded.startsWith("//") || !apiPath(provider, pathname, decoded)) return null;
    const target = new URL(`${origin}${basePath}${path}`);
    if (target.origin !== origin || target.pathname !== `${basePath}${pathname}` ||
      hasBlockedParameter(getFormKeys(target.search))) return null;
    return target;
  };

  return {
    provider,
    origin,
    basePath,
    resolve,
    async forward({ method, path, headers, body, signal }) {
      const target = resolve(path);
      if (!target || !methods.has(method) || (body?.byteLength && ["GET", "HEAD"].includes(method)))
        throw new AgentProxyUpstreamInputError("Invalid provider API request.");

      const supplied = new Headers(headers);
      const outgoing = new Headers();
      for (const name of forwardedHeaders) {
        const value = supplied.get(name);
        if (value !== null) outgoing.set(name, value);
      }
      outgoing.set(...auth);
      outgoing.set("user-agent", "GitHome-Agent-Proxy");
      if (provider === "github") {
        outgoing.set("x-github-api-version", supplied.get("x-github-api-version") ?? "2022-11-28");
      }

      if (body?.byteLength) await validateBody(body, outgoing.get("content-type"));
      signal.throwIfAborted();
      return fetchUpstream(target, {
        method,
        headers: outgoing,
        body: body?.byteLength ? body : undefined,
        redirect: "manual",
        signal,
      });
    },
  };
}
