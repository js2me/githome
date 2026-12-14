import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';

import {
  statusAction,
  type StatusActionNode,
} from '../../src/shared/api/gitlab/endpoints/pipelines/graph/status-action';

const endpoint = '/githome-api/scheduled-plays';
const query = `query PipelineGraphMetadataForScheduledPlay($path: ID!, $id: CiPipelineID!, $after: String) {
  project(fullPath: $path) {
    pipeline(id: $id) {
      jobs(first: 100, after: $after, whenExecuted: ["manual"], retried: false) {
        nodes { id kind status detailedStatus { action { method path icon confirmationMessage } } }
        pageInfo { hasNextPage endCursor }
      }
    }
  }
}`;

interface Target {
  projectId: number;
  projectPath: string;
  pipelineId: number;
  jobId: number;
  host: string;
  basePath: string;
  protocol: string;
  token: string;
  localPort: number;
}

interface JobNode {
  id: string;
  kind: string;
  status: string;
  detailedStatus?: {
    action?: StatusActionNode;
  };
}

class RequestError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

function isTemporary(error: unknown) {
  return (
    error instanceof TypeError ||
    (error instanceof Error && error.name === 'TimeoutError') ||
    (error instanceof RequestError &&
      (error.status >= 500 || error.status === 408 || error.status === 429))
  );
}

async function gitlab(
  target: Target,
  path: string,
  body: object,
  signal: AbortSignal,
) {
  const response = await fetch(
    `http://127.0.0.1:${target.localPort}/git-proxy/${encodeURIComponent(target.host)}${target.basePath}${path}`,
    {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/json',
        'PRIVATE-TOKEN': target.token,
        'x-gitlab-proxy-protocol': target.protocol,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
    },
  );
  if (!response.ok || path !== '/api/graphql') {
    // Once Play is accepted, a missing/truncated response body is not a reason to resend.
    await response.body?.cancel().catch(() => {});
    if (!response.ok) throw new RequestError(response.status);
    return;
  }
  return response.json();
}

async function lookup(
  target: Target,
  signal: AbortSignal,
): Promise<JobNode | undefined> {
  const cursors = new Set<string>();
  let after: string | null = null;
  for (;;) {
    const result = await gitlab(
      target,
      '/api/graphql',
      {
        query,
        variables: {
          path: target.projectPath,
          id: `gid://gitlab/Ci::Pipeline/${target.pipelineId}`,
          after,
        },
      },
      signal,
    );
    if (result.errors?.length) throw new Error(result.errors[0].message);
    const jobs = result.data?.project?.pipeline?.jobs;
    if (!Array.isArray(jobs?.nodes))
      throw new Error('GitLab pipeline unavailable');
    const job = jobs.nodes.find(
      (entry: JobNode | null) =>
        entry?.id === `gid://gitlab/Ci::Build/${target.jobId}`,
    );
    if (job || !jobs.pageInfo?.hasNextPage) return job;
    after = jobs.pageInfo.endCursor;
    if (!after || cursors.has(after))
      throw new Error('Invalid GitLab pagination');
    cursors.add(after);
  }
}

export class ScheduledPlayServer {
  private readonly entries = new Map<
    string,
    { controller: AbortController; playing: boolean }
  >();
  private readonly errors = new Map<string, string>();
  get active() {
    return this.entries.size > 0;
  }
  onActive?: () => void;
  onIdle?: () => void;

  private remove(key: string) {
    if (this.entries.delete(key) && !this.active) this.onIdle?.();
  }

  private async watch(
    key: string,
    target: Target,
    entry: { controller: AbortController; playing: boolean },
  ) {
    const { signal } = entry.controller;
    try {
      while (!signal.aborted) {
        try {
          const job = await lookup(target, signal);
          signal.throwIfAborted();
          if (job?.kind !== 'BUILD') return;
          if (job.status === 'CREATED') {
            await delay(5000, undefined, { signal });
            continue;
          }
          const action = job.detailedStatus?.action;
          if (job.status !== 'MANUAL' || statusAction(action) !== 'play')
            return;
          if (action?.confirmationMessage)
            throw new Error(action.confirmationMessage);
          entry.playing = true;
          await gitlab(
            target,
            `/api/v4/projects/${target.projectId}/jobs/${target.jobId}/play`,
            {},
            signal,
          );
          return;
        } catch (error) {
          if (!isTemporary(error)) throw error;
          // The POST may have reached GitLab. Check the exact build again before retrying.
          entry.playing = false;
          await delay(10_000, undefined, { signal });
        }
      }
    } catch (error) {
      if (!signal.aborted)
        this.errors.set(
          key,
          error instanceof Error ? error.message : String(error),
        );
    } finally {
      if (this.entries.get(key) === entry) this.remove(key);
    }
  }

  handle(req: IncomingMessage, res: ServerResponse, url: string) {
    if (url !== endpoint) return false;
    void this.respond(req, res).catch((error) => {
      res.writeHead(error instanceof RequestError ? error.status : 400).end();
    });
    return true;
  }

  private async respond(req: IncomingMessage, res: ServerResponse) {
    const token = req.headers['private-token'];
    if (
      req.method !== 'POST' ||
      typeof token !== 'string' ||
      !token ||
      req.headers['content-type'] !== 'application/json' ||
      (req.headers.origin &&
        new URL(req.headers.origin).host !== req.headers.host)
    )
      throw new RequestError(403);
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 16_384) throw new RequestError(413);
    }
    const {
      operation,
      projectId,
      projectPath,
      pipelineId,
      jobId,
      gitlabUrl,
      account,
    } = JSON.parse(body);
    const upstream = new URL(gitlabUrl);
    if (
      !['https:', 'http:'].includes(upstream.protocol) ||
      upstream.username ||
      upstream.password ||
      upstream.search ||
      upstream.hash ||
      typeof account !== 'string' ||
      !account
    )
      throw new RequestError(400);
    const basePath = upstream.pathname.replace(/\/+$/, '');
    const accountPrefix =
      createHash('sha256')
        .update(JSON.stringify([upstream.origin, basePath, token, account]))
        .digest('hex') + '/';
    if (operation === 'forget') {
      for (const [key, entry] of this.entries) {
        if (!key.startsWith(accountPrefix)) continue;
        entry.controller.abort();
        this.remove(key);
      }
      for (const key of this.errors.keys())
        if (key.startsWith(accountPrefix)) this.errors.delete(key);
      this.sendState(res, accountPrefix);
      return;
    }
    if (
      typeof projectPath !== 'string' ||
      !projectPath ||
      ![projectId, pipelineId, ...(operation === 'list' ? [] : [jobId])].every(
        (id) => Number.isSafeInteger(id) && id > 0,
      )
    )
      throw new RequestError(400);
    const scope =
      accountPrefix +
      JSON.stringify([projectId, projectPath, pipelineId]) +
      '/';
    const key = scope + jobId;
    const entry = this.entries.get(key);
    if (operation === 'add' && !entry) {
      const next = { controller: new AbortController(), playing: false };
      if (!this.active) this.onActive?.();
      this.entries.set(key, next);
      this.errors.delete(key);
      void this.watch(
        key,
        {
          projectId,
          projectPath,
          pipelineId,
          jobId,
          host: upstream.host,
          basePath,
          protocol: upstream.protocol.slice(0, -1),
          token,
          localPort: req.socket.localPort!,
        },
        next,
      );
    } else if (operation === 'cancel') {
      if (entry?.playing) throw new RequestError(409);
      entry?.controller.abort();
      this.remove(key);
      this.errors.delete(key);
    } else if (operation !== 'list' && operation !== 'add')
      throw new RequestError(400);
    this.sendState(res, scope);
  }

  private sendState(res: ServerResponse, scope: string) {
    const jobs = [...this.entries]
      .filter(([key]) => key.startsWith(scope))
      .map(([key, entry]) => ({
        id: Number(key.slice(scope.length)),
        playing: entry.playing,
      }));
    const errors = [...this.errors]
      .filter(([key]) => key.startsWith(scope))
      .map(([key, message]) => `#${key.slice(scope.length)} — ${message}`);
    res
      .writeHead(200, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      })
      .end(JSON.stringify({ jobs, errors }));
  }

  close() {
    this.onActive = undefined;
    for (const entry of this.entries.values()) entry.controller.abort();
    if (this.active) {
      this.entries.clear();
      this.onIdle?.();
    }
    this.onIdle = undefined;
  }
}
