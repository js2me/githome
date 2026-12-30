import type { IncomingMessage, ServerResponse } from "node:http";
import http from "node:http";
import https from "node:https";

export const GIT_PROXY_PREFIX = "/git-proxy";

const getPrivateToken = (req: IncomingMessage) => {
  const authHeader = req.headers["private-token"] ?? req.headers["PRIVATE-TOKEN"];
  return Array.isArray(authHeader) ? authHeader[0] : authHeader;
};

export const proxyGitlabRequest = (
  req: IncomingMessage,
  res: ServerResponse,
  target: URL,
) => {
  const headers = { ...req.headers };
  delete headers["x-gitlab-proxy-protocol"];
  delete headers["x-gitlab-proxy-host"];
  delete headers.host;
  delete headers.connection;

  const token = getPrivateToken(req);
  if (token) {
    headers["PRIVATE-TOKEN"] = token;
    delete headers["private-token"];
  }

  headers.host = target.host;

  const client = target.protocol === "https:" ? https : http;
  const proxyReq = client.request(
    {
      protocol: target.protocol,
      hostname: target.hostname,
      port: target.port || undefined,
      path: `${target.pathname}${target.search}`,
      method: req.method,
      headers,
      rejectUnauthorized: false,
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode ?? 502, proxyRes.headers);
      // An interrupted response cannot be turned into a 502 after headers.
      // Close the client stream so fetch rejects instead of waiting forever.
      proxyRes.on("error", () => res.destroy());
      proxyRes.pipe(res);
    },
  );

  proxyReq.on("error", (error) => {
    if (res.destroyed) return;
    if (res.headersSent) {
      res.destroy();
    } else {
      res.statusCode = 502;
      res.end(`GitLab proxy error: ${error.message}`);
    }
  });

  if (req.method === "GET" || req.method === "HEAD") {
    res.on("close", () => {
      if (!res.writableFinished) proxyReq.destroy();
    });
    proxyReq.setTimeout(60_000, () => proxyReq.destroy(new Error("GitLab read timed out")));
    proxyReq.end();
    return;
  }

  req.pipe(proxyReq);
};

export const handleGitlabProxyRequest = (
  req: IncomingMessage,
  res: ServerResponse,
  url: string,
): boolean => {
  if (!url.startsWith(`${GIT_PROXY_PREFIX}/`)) {
    return false;
  }

  const match = url.match(/^\/git-proxy\/([^/?#]+)(\/.*)?$/);
  if (!match) {
    res.statusCode = 400;
    res.end("GitLab proxy error: invalid target");
    return true;
  }

  const proxyHost = decodeURIComponent(match[1]!);
  const proxyPath = match[2] || "/";
  const protocol =
    (req.headers["x-gitlab-proxy-protocol"] as string | undefined) ?? "https";

  try {
    const target = new URL(`${protocol}://${proxyHost}${proxyPath}`);
    // GitLab prioritizes private_token in the query over the account header.
    // Keep credentials out of upstream URLs and logs, including legacy links.
    if (target.searchParams.has("private_token")) target.searchParams.delete("private_token");

    proxyGitlabRequest(req, res, target);
  } catch (error) {
    res.statusCode = 400;
    res.end(
      `GitLab proxy error: ${
        error instanceof Error ? error.message : "invalid target"
      }`,
    );
  }

  return true;
};
