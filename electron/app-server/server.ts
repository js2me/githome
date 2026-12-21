import { once } from "node:events";
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import path from "node:path";
import { createForgeProxyHandler } from "../forge-proxy";
import { handleGitlabProxyRequest } from "../gitlab-proxy";

import { ScheduledPlayServer } from "./scheduled-plays";

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".map": "application/json",
  ".wasm": "application/wasm",
};

const getContentType = (filePath: string) =>
  MIME_TYPES[path.extname(filePath).toLowerCase()] ?? "application/octet-stream";

const APP_SERVER_HOST = "127.0.0.1";
const APP_SERVER_PORT = 14_200;
export const APP_ORIGIN = `http://${APP_SERVER_HOST}:${APP_SERVER_PORT}`;

const listen = async (server: Server, port: number) => {
  const listening = once(server, "listening");
  server.listen(port, APP_SERVER_HOST);
  await listening;
};

const resolveStaticPath = (distPath: string, requestPath: string) => {
  const pathname = decodeURIComponent(requestPath.split("?")[0] ?? "/");
  const relativePath =
    pathname === "/" ? "index.html" : pathname.replace(/^\//, "");
  const normalizedDist = path.resolve(distPath);
  const absolutePath = path.resolve(normalizedDist, relativePath);

  if (
    absolutePath !== normalizedDist &&
    !absolutePath.startsWith(`${normalizedDist}${path.sep}`)
  ) {
    return null;
  }

  if (existsSync(absolutePath) && statSync(absolutePath).isFile()) {
    return absolutePath;
  }

  const indexFallback = path.join(normalizedDist, "index.html");
  return existsSync(indexFallback) ? indexFallback : null;
};

export const startAppServer = async (
  distPath: string,
  version: string,
  port = APP_SERVER_PORT,
) => {
  const scheduledPlays = new ScheduledPlayServer();
  const handleForgeProxyRequest = createForgeProxyHandler(version);
  const server = createServer((req, res) => {
    const url = req.url ?? "/";

    if (scheduledPlays.handle(req, res, url) || handleForgeProxyRequest(req, res, url) || handleGitlabProxyRequest(req, res, url)) {
      return;
    }

    const filePath = resolveStaticPath(distPath, url.split("?")[0] ?? "/");
    if (!filePath) {
      res.statusCode = 404;
      res.end("Not found");
      return;
    }

    res.setHeader("Content-Type", getContentType(filePath));
    createReadStream(filePath).pipe(res);
  });

  try {
    await listen(server, port);
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code !== "EADDRINUSE" && code !== "EACCES") throw error;
    await listen(server, 0);
  }

  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Could not determine the GitHome server port");
  }
  return {
    scheduledPlays,
    url: `http://${APP_SERVER_HOST}:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        scheduledPlays.close();
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
};
