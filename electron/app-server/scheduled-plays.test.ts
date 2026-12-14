import { EventEmitter, once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, it } from 'vitest';
import { startAppServer } from './server';

it.each(['play', 'cancel', 'confirm'] as const)(
  'handles %s after the scheduling request has finished',
  async (scenario) => {
    const events = new EventEmitter();
    const release = once(events, 'release');
    const lookup = once(events, 'lookup');
    let plays = 0;
    const upstream = createServer(async (req, res) => {
      if (req.url?.startsWith('/api/graphql')) {
        events.emit('lookup');
        await release;
        const job = {
          id: 'gid://gitlab/Ci::Build/3',
          kind: 'BUILD',
          status: 'MANUAL',
          detailedStatus: {
            action: {
              method: 'POST',
              path: '/jobs/3/play',
              confirmationMessage:
                scenario === 'confirm' ? 'Confirm deployment?' : null,
            },
          },
        };
        res.end(
          JSON.stringify({
            data: { project: { pipeline: { jobs: { nodes: [job] } } } },
          }),
        );
      } else {
        if (
          req.method === 'POST' &&
          req.url?.startsWith('/api/v4/projects/1/jobs/3/play?')
        )
          plays++;
        res.end('{}');
      }
    });
    upstream.listen(0, '127.0.0.1');
    await once(upstream, 'listening');
    // Do not reuse a pooled connection to the previous scenario's closed server.
    const app = await startAppServer('resources', 'test', 0);
    const change = async (operation: string, token = 'demo') => {
      const res = await fetch(
        new URL('/githome-api/scheduled-plays', app.url),
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'private-token': token,
          },
          body: JSON.stringify({
            operation,
            account: 'demo',
            projectId: 1,
            projectPath: 'demo/repo',
            pipelineId: 2,
            jobId: 3,
            gitlabUrl: `http://127.0.0.1:${(upstream.address() as AddressInfo).port}`,
          }),
        },
      );
      expect(res.status).toBe(200);
      return res.json();
    };
    try {
      expect((await change('add')).jobs).toHaveLength(1);
      await lookup;
      expect((await change('list', 'other')).jobs).toEqual([]);
      expect((await change('add')).jobs).toHaveLength(1);
      if (scenario === 'cancel') await change('cancel');
      const idle = onceIdle();
      events.emit('release');
      await idle;
      const state = await change('list');
      expect(state.jobs).toEqual([]);
      expect(plays).toBe(scenario === 'play' ? 1 : 0);
      if (scenario === 'confirm')
        expect(state.errors.join()).toContain('Confirm deployment?');
    } finally {
      events.emit('release');
      await app.close();
      upstream.closeAllConnections();
      upstream.close();
    }
    function onceIdle() {
      return new Promise<void>((resolve) => {
        if (!app.scheduledPlays.active) resolve();
        else app.scheduledPlays.onIdle = resolve;
      });
    }
  },
);
