import { EventEmitter, once } from 'node:events';
import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, it, vi } from 'vitest';
import { startAppServer } from './server';

// Keep the HTTP boundary real, just skip the five/ten second polling delays.
vi.mock('node:timers/promises', () => ({
  setTimeout: async (
    _ms: number,
    _: undefined,
    { signal }: { signal: AbortSignal },
  ) => {
    signal.throwIfAborted();
  },
}));

const graph = (status: string, confirmationMessage?: string) => {
  const job = {
    id: 'gid://gitlab/Ci::Build/3',
    kind: 'BUILD',
    status,
    detailedStatus: {
      action: { method: 'POST', path: '/jobs/3/play', confirmationMessage },
    },
  };
  return JSON.stringify({
    data: { project: { pipeline: { jobs: { nodes: [job] } } } },
  });
};

async function fixture(handler: RequestListener) {
  const credentials: (string | string[] | undefined)[] = [];
  const upstream = createServer((req, res) => {
    credentials.push(req.headers['private-token']);
    handler(req, res);
  });
  upstream.listen(0, '127.0.0.1');
  await once(upstream, 'listening');
  const app = await startAppServer('resources', 'test', 0);
  const active = vi.fn();
  const idle = vi.fn();
  app.scheduledPlays.onActive = active;
  app.scheduledPlays.onIdle = idle;
  const change = async (
    operation: string,
    token = 'demo',
    base = '/gitlab',
  ) => {
    const res = await fetch(new URL('/githome-api/scheduled-plays', app.url), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'private-token': token },
      body: JSON.stringify({
        operation,
        account: 'demo',
        projectId: 1,
        projectPath: 'demo/repo',
        pipelineId: 2,
        jobId: 3,
        gitlabUrl: `http://127.0.0.1:${(upstream.address() as AddressInfo).port}${base}`,
      }),
    });
    expect(res.status).toBe(200);
    return res.json();
  };
  return {
    active,
    idle,
    change,
    async close() {
      await app.close();
      upstream.closeAllConnections();
      upstream.close();
      expect(credentials.length).toBeGreaterThan(0);
      expect(credentials.every((token) => token === 'demo')).toBe(true);
    },
  };
}

it.each(['play', 'cancel', 'forget', 'confirm'] as const)(
  'handles %s after the scheduling request has finished',
  async (scenario) => {
    const events = new EventEmitter();
    const release = once(events, 'release');
    const lookup = once(events, 'lookup');
    let plays = 0;
    const app = await fixture(async (req, res) => {
      if (req.url === '/gitlab/api/graphql') {
        events.emit('lookup');
        await release;
        res.end(
          graph(
            'MANUAL',
            scenario === 'confirm' ? 'Confirm deployment?' : undefined,
          ),
        );
      } else {
        if (
          req.method === 'POST' &&
          req.url === '/gitlab/api/v4/projects/1/jobs/3/play'
        )
          plays++;
        res.end('{}');
      }
    });
    try {
      expect((await app.change('add')).jobs).toHaveLength(1);
      await lookup;
      expect((await app.change('list', 'other')).jobs).toEqual([]);
      expect((await app.change('list', 'demo', '/other')).jobs).toEqual([]);
      await app.change('forget', 'other');
      expect((await app.change('add')).jobs).toHaveLength(1);
      expect(app.active).toHaveBeenCalledTimes(1);
      expect(app.idle).not.toHaveBeenCalled();
      if (scenario === 'cancel' || scenario === 'forget')
        await app.change(scenario);
      events.emit('release');
      await vi.waitFor(() => expect(app.idle).toHaveBeenCalledTimes(1));
      const state = await app.change('list');
      expect(state.jobs).toEqual([]);
      expect(plays).toBe(scenario === 'play' ? 1 : 0);
      if (scenario === 'confirm')
        expect(state.errors.join()).toContain('Confirm deployment?');
    } finally {
      events.emit('release');
      await app.close();
    }
  },
);

it.each(['MANUAL', 'RUNNING', 'FAILED'] as const)(
  'rechecks the original job after a lost Play response and sees %s',
  async (status) => {
    const calls: string[] = [];
    const app = await fixture((req, res) => {
      if (req.url === '/gitlab/api/graphql') {
        calls.push('lookup');
        if (calls.length === 1) res.writeHead(503).end();
        else
          res.end(
            graph(
              calls.length === 2
                ? 'CREATED'
                : calls.length === 3
                  ? 'MANUAL'
                  : status,
            ),
          );
      } else {
        calls.push('play');
        if (calls.length === 4) res.writeHead(502).end();
        else res.writeHead(204).end();
      }
    });
    try {
      await app.change('add');
      await vi.waitFor(() => expect(app.idle).toHaveBeenCalledTimes(1));
      expect(calls).toEqual([
        'lookup',
        'lookup',
        'lookup',
        'play',
        'lookup',
        ...(status === 'MANUAL' ? ['play'] : []),
      ]);
      expect(app.active).toHaveBeenCalledTimes(1);
      expect(await app.change('list')).toEqual({ jobs: [], errors: [] });
    } finally {
      await app.close();
    }
  },
);

it('stops on a permanent error and reports the job to its account', async () => {
  const app = await fixture((_req, res) => res.writeHead(403).end());
  try {
    await app.change('add');
    await vi.waitFor(() => expect(app.idle).toHaveBeenCalledTimes(1));
    expect((await app.change('list')).errors).toEqual(['#3 — HTTP 403']);
    expect((await app.change('list', 'other')).errors).toEqual([]);
    expect((await app.change('forget')).errors).toEqual([]);
  } finally {
    await app.close();
  }
});
