import type { ClientRequest, IncomingMessage, ServerResponse } from 'node:http';
import { request, type RequestOptions } from 'node:https';
import { CLOUD_API, CLOUD_PROXY_PREFIX } from '../src/shared/api/forge/cloud-origins';

const forwardedHeaders = [
  'accept',
  'authorization',
  'content-type',
  'content-length',
  'x-github-api-version',
] as const;

export const resolveCloudProxyTarget = (url: string): URL | null => {
  const match = /^\/forge-proxy\/(github|bitbucket)(\/[^#]*)$/.exec(url);
  if (!match) return null;
  const { origin, prefix } = match[1] === 'github' ? CLOUD_API.github : CLOUD_API.bitbucket;
  const target = new URL(origin + match[2]);
  return target.origin === origin && target.pathname.startsWith(prefix) ? target : null;
};

const githubJobLogPath = /^\/repos\/[\w.-]+\/[\w.-]+\/actions\/jobs\/[1-9]\d*\/logs$/;

const signedLogUrl = (location: string | undefined) => {
  if (!location) return null;
  try {
    const url = new URL(location);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      (url.hostname.endsWith('.actions.githubusercontent.com') ||
        url.hostname.endsWith('.blob.core.windows.net')) ? url : null;
  } catch {
    return null;
  }
};

type UpstreamRequest = (
  target: URL,
  options: RequestOptions,
  onResponse: (response: IncomingMessage) => void,
) => ClientRequest;

export const createForgeProxyHandler = (
  version: string,
  requestUpstream: UpstreamRequest = request,
) => (
  req: IncomingMessage,
  res: ServerResponse,
  url: string,
): boolean => {
  if (!url.startsWith(`${CLOUD_PROXY_PREFIX}/`)) return false;
  const target = resolveCloudProxyTarget(url);

  const path = target?.pathname ?? '';
  const github = target?.origin === CLOUD_API.github.origin;
  const comment = /^\/repos\/[\w.-]+\/[\w.-]+\/(?:issues|pulls)\/comments\/[1-9]\d*$/.test(path);
  const pull = /^\/repos\/[\w.-]+\/[\w.-]+\/pulls\/[1-9]\d*$/.test(path);
  const removableMetadata = /^\/repos\/[\w.-]+\/[\w.-]+\/issues\/[1-9]\d*\/(?:labels\/[^/]+|reactions\/[1-9]\d*)$/.test(path);
  const canWrite = github && (
    (req.method === 'PATCH' && (comment || pull)) ||
    (req.method === 'PUT' && /^\/repos\/[\w.-]+\/[\w.-]+\/pulls\/[1-9]\d*\/merge$/.test(path)) ||
    (req.method === 'DELETE' && (comment || removableMetadata || /^\/repos\/[\w.-]+\/[\w.-]+\/pulls\/[1-9]\d*\/requested_reviewers$/.test(path)))
  );
  if (!target || (req.method !== 'GET' && req.method !== 'POST' && !canWrite)) {
    res.writeHead(target ? 405 : 400).end();
    return true;
  }

  const headers = {
    ...Object.fromEntries(
      forwardedHeaders.flatMap((name) => req.headers[name] ? [[name, req.headers[name]]] : []),
    ),
    'user-agent': `GitHome/${version}`,
  };
  const jobLog = github && req.method === 'GET' &&
    req.headers.accept === 'text/plain' && githubJobLogPath.test(target.pathname);
  const isPlainText = jobLog || (
    req.method === 'GET' && target.origin === CLOUD_API.bitbucket.origin &&
    req.headers.accept === 'text/plain' &&
    /^\/2\.0\/repositories\/[^/]+\/[^/]+\/(?:diff|src)\//.test(target.pathname)
  );
  const sendResponse = (response: IncomingMessage) => {
    const status = response.statusCode ?? 502;
    if (status >= 300 && status < 400) {
      response.resume();
      res.writeHead(502).end();
      return;
    }
    res.writeHead(status, {
      'content-type': isPlainText ? 'text/plain; charset=utf-8' : 'application/json',
      'x-content-type-options': 'nosniff',
      'cache-control': 'no-store',
      ...(response.headers.link && !jobLog && { link: response.headers.link }),
    });
    response.on('error', () => res.destroy());
    response.pipe(res);
  };
  const upstream = requestUpstream(target, { method: req.method, headers }, (response) => {
    const status = response.statusCode ?? 502;
    const signed = jobLog && [301, 302, 303, 307, 308].includes(status) && signedLogUrl(response.headers.location);
    if (!signed) {
      sendResponse(response);
      return;
    }
    response.resume();
    // The redirect is a short-lived signed URL. Never forward the token or cookies.
    const download = requestUpstream(signed, { method: 'GET' }, sendResponse);
    download.on('error', () => {
      if (res.headersSent) res.destroy();
      else res.writeHead(502).end();
    });
    res.on('close', () => download.destroy());
    download.end();
  });
  upstream.on('error', () => {
    if (res.headersSent) res.destroy();
    else res.writeHead(502).end();
  });
  res.on('close', () => upstream.destroy());
  req.pipe(upstream);
  return true;
};
