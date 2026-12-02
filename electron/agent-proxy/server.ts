import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { ForgeConnection } from "../../src/shared/api/forge/connection";
import type { AgentProxyMode } from "../../src/shared/lib/agent-proxy/types";
import { AgentProxyRegistry } from "./registry";
import { AgentProxyUpstreamInputError, type AgentProxyUpstream } from "./upstream";

const host = "127.0.0.1";
const route = "/v1/upstream";
const timeLimit = 45_000;
const maxUpload = 8 * 1024 * 1024;
const maxDownload = 16 * 1024 * 1024;
const reads = new Set(["GET", "HEAD"]);
const writes = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const requestHeaders = [
  "accept", "content-type", "if-none-match", "if-modified-since", "if-match",
  "if-unmodified-since", "range", "x-github-api-version",
] as const;
const responseHeaders = [
  "etag", "last-modified", "retry-after", "content-range", "accept-ranges",
  "x-next-page", "x-prev-page", "x-page", "x-per-page", "x-total", "x-total-pages",
  "x-ratelimit-limit", "x-ratelimit-remaining", "x-ratelimit-reset", "x-ratelimit-used",
  "ratelimit-limit", "ratelimit-remaining", "ratelimit-reset",
] as const;

class HttpError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

const safeHeaders = { "cache-control": "no-store", "x-content-type-options": "nosniff" };

const json = (res: ServerResponse, status: number, data: object) => {
  res.writeHead(status, {
    ...safeHeaders,
    "content-type": "application/json; charset=utf-8",
    ...(status === 401 && { "www-authenticate": 'Bearer realm="GitHome Agent API"' }),
    ...(status >= 400 && { connection: "close" }),
  }).end(JSON.stringify(data));
};

const readUpload = async (req: IncomingMessage, signal: AbortSignal): Promise<ArrayBuffer | undefined> => {
  signal.throwIfAborted();
  if (Number(req.headers["content-length"]) > maxUpload)
    throw new HttpError(413, "request_too_large");
  const chunks: Buffer[] = [];
  let size = 0;
  const abort = () => req.destroy();
  signal.addEventListener("abort", abort, { once: true });
  try {
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      const bytes = chunk as Buffer;
      size += bytes.length;
      if (size > maxUpload) throw new HttpError(413, "request_too_large");
      chunks.push(bytes);
    }
  } finally {
    signal.removeEventListener("abort", abort);
  }
  if (!size) return undefined;
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes.buffer;
};

const readDownload = async (response: Response) => {
  const reader = response.body?.getReader();
  if (!reader) return undefined;
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    if (Number(response.headers.get("content-length")) > maxDownload)
      throw new HttpError(502, "upstream_response_too_large");
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxDownload) throw new HttpError(502, "upstream_response_too_large");
      chunks.push(value);
    }
    return Buffer.concat(chunks, size);
  } finally {
    void reader.cancel().catch(() => {});
  }
};

const rewriteLinks = (
  value: string,
  request: URL,
  upstream: AgentProxyUpstream,
  baseUrl: string,
) => value.split(/,(?=\s*<)/).flatMap((link) => {
  const match = /^\s*<([^<>]+)>\s*;(.*)$/.exec(link);
  const relation = match?.[2].match(/(?:^|;)\s*rel="?(next|prev|first|last)"?(?=\s*(?:;|$))/i)?.[1];
  if (!match || !relation) return [];
  try {
    const target = new URL(match[1], request);
    if (target.origin !== upstream.origin || target.username || target.password || target.hash ||
      !target.pathname.startsWith(`${upstream.basePath}/`)) return [];
    const native = target.pathname.slice(upstream.basePath.length) + target.search;
    if (upstream.resolve(native)?.href !== target.href) return [];
    return [`<${baseUrl}${native}>; rel="${relation.toLowerCase()}"`];
  } catch {
    return [];
  }
}).join(", ");

const contentType = (response: Response) => {
  const mime = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (mime === "application/json" || /^application\/[\w.+-]+\+json$/.test(mime))
    return mime;
  if (mime.startsWith("text/")) return "text/plain; charset=utf-8";
  return "application/octet-stream";
};

const isGraphql = (target: URL, upstream: AgentProxyUpstream) => {
  const path = target.pathname.slice(upstream.basePath.length);
  return path === "/graphql" || path === "/api/graphql";
};

const finishResponse = (
  res: ServerResponse, status: number, headers: Record<string, string>,
  body: Buffer | undefined, signal: AbortSignal,
) => new Promise<void>((resolve, reject) => {
  const finish = () => {
    res.removeListener("finish", finish);
    res.removeListener("close", finish);
    signal.removeEventListener("abort", abort);
    resolve();
  };
  const abort = () => {
    res.destroy();
    finish();
  };
  if (signal.aborted || res.destroyed) { abort(); return; }
  res.once("finish", finish);
  res.once("close", finish);
  signal.addEventListener("abort", abort, { once: true });
  try {
    res.writeHead(status, headers).end(body);
  } catch (error) {
    reject(error);
    finish();
  }
});

export class AgentProxyServer {
  private server?: Server;
  private listening?: Promise<string>;
  private closed = false;
  private activeRequests = 0;

  constructor(readonly registry = new AgentProxyRegistry()) {}

  async create(connection: ForgeConnection, mode: AgentProxyMode) {
    const baseUrl = await this.listen();
    if (this.closed) throw new Error("GitHome Agent API is closed");
    return this.registry.create(connection, mode, baseUrl);
  }

  close() {
    this.closed = true;
    this.registry.close();
    this.server?.close();
    this.server?.closeAllConnections();
  }

  private listen(): Promise<string> {
    if (this.closed) return Promise.reject(new Error("GitHome Agent API is closed"));
    return this.listening ??= new Promise<string>((resolve, reject) => {
      const server = createServer({
        requestTimeout: timeLimit,
        headersTimeout: 8_000,
        keepAliveTimeout: 5_000,
        connectionsCheckingInterval: 2_000,
        maxHeaderSize: 16 * 1024,
      }, (req, res) => { void this.handle(req, res); });
      this.server = server;
      server.maxConnections = 128;
      server.maxRequestsPerSocket = 1_000;
      server.once("error", () => {
        this.listening = undefined;
        if (this.server === server) this.server = undefined;
        reject(new Error("Could not open the GitHome Agent API listener"));
      });
      server.listen(0, host, () => {
        const address = server.address();
        if (!address || typeof address === "string") {
          reject(new Error("Could not resolve the GitHome Agent API address"));
          return;
        }
        resolve(`http://${host}:${address.port}${route}`);
      });
    });
  }

  private async handle(req: IncomingMessage, res: ServerResponse) {
    const local = new AbortController();
    const timeout = AbortSignal.timeout(timeLimit);
    res.once("close", () => local.abort());
    try {
      if (req.headers.host !== `${host}:${req.socket.localPort}` ||
        req.headers.origin !== undefined || req.headers["sec-fetch-site"] !== undefined)
        throw new HttpError(403, "local_clients_only");

      const record = this.registry.authenticate(req.headers.authorization);
      if (!record) throw new HttpError(401, "invalid_agent_token");
      const { grant, upstream } = record;
      const method = req.method ?? "";
      if (req.url === "/v1/connection") {
        if (method !== "GET") throw new HttpError(405, "method_not_allowed");
        json(res, 200, grant);
        return;
      }
      if (!req.url?.startsWith(`${route}/`)) throw new HttpError(404, "unknown_endpoint");
      const path = req.url.slice(route.length);
      const target = upstream.resolve(path);
      if (!target) throw new HttpError(400, "invalid_provider_path");

      if (!reads.has(method) && !writes.has(method)) throw new HttpError(405, "method_not_allowed");
      if (grant.mode === "read" && (!reads.has(method) || isGraphql(target, upstream)))
        throw new HttpError(403, "write_access_required");
      if (record.activeRequests >= 4 || this.activeRequests >= 8)
        throw new HttpError(429, "too_many_requests");

      record.activeRequests++;
      this.activeRequests++;
      try {
        const signal = AbortSignal.any([local.signal, timeout, record.controller.signal]);
        if (reads.has(method) && (req.headers["transfer-encoding"] || Number(req.headers["content-length"])))
          throw new HttpError(400, "unexpected_request_body");
        const body = writes.has(method) ? await readUpload(req, signal) : undefined;
        signal.throwIfAborted();
        const headers = new Headers();
        for (const name of requestHeaders) {
          const value = req.headers[name];
          if (typeof value === "string") headers.set(name, value);
        }
        const response = await upstream.forward({ method, path, headers, body, signal });
        if (response.status >= 300 && response.status < 400 && response.status !== 304) {
          void response.body?.cancel().catch(() => {});
          throw new HttpError(502, "upstream_redirect_blocked");
        }

        if (method === "HEAD") void response.body?.cancel().catch(() => {});
        const bytes = method === "HEAD" ? undefined : await readDownload(response);
        signal.throwIfAborted();
        const output: Record<string, string> = { ...safeHeaders, "content-type": contentType(response) };
        for (const name of responseHeaders) {
          const value = response.headers.get(name);
          if (value) output[name] = value;
        }
        const link = response.headers.get("link");
        if (link) {
          const rewritten = rewriteLinks(link, target, upstream, grant.baseUrl);
          if (rewritten) output.link = rewritten;
        }
        if (bytes) output["content-length"] = String(bytes.byteLength);
        else if (method === "HEAD") {
          const length = response.headers.get("content-length");
          if (length && /^\d+$/.test(length)) output["content-length"] = length;
        }
        await finishResponse(res, response.status, output, bytes, signal);
      } catch (error) {
        if (record.controller.signal.aborted) throw new HttpError(401, "invalid_agent_token");
        throw error;
      } finally {
        record.activeRequests--;
        this.activeRequests--;
      }
    } catch (error) {
      if (res.destroyed || res.headersSent) return;
      const problem = error instanceof HttpError ? error :
        error instanceof AgentProxyUpstreamInputError ? new HttpError(400, "invalid_upstream_request") :
        timeout.aborted ? new HttpError(504, "upstream_timeout") :
        new HttpError(502, "upstream_request_failed");
      req.resume();
      json(res, problem.status, { error: problem.code });
    }
  }
}
