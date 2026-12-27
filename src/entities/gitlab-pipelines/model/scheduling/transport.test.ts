import { observable } from '@xmob/core';
import { afterEach, expect, it, vi } from 'vitest';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';

const native = vi.hoisted(() => ({
  request: vi.fn(async () => ({ jobs: [], errors: [] })),
  syncAccounts: vi.fn(async () => {}),
  platform: 'android',
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => native.platform === 'android',
    getPlatform: () => native.platform,
  },
  registerPlugin: (name: string) => {
    expect(name).toBe('ScheduledPlays');
    return native;
  },
}));

const connection: GitLabConnection = {
  id: 'device-demo',
  gitlabUrl: 'gitlab.test/self-hosted/',
  gitToken: 'fixture-token',
};
const target = {
  connection,
  projectId: 4,
  projectPath: 'demo/git',
  pipelineId: 5,
  currentConnection: () => connection,
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  vi.resetModules();
  native.platform = 'android';
});

it('delegates add, list and cancel to the Android service without an HTTP or WebView timer fallback', async () => {
  const http = vi.fn();
  vi.stubGlobal('fetch', http);
  const { hasBackgroundPlays, requestPlays } = await import('./transport');
  expect(hasBackgroundPlays).toBe(true);
  await requestPlays(target, 'add', 6);
  await requestPlays(target, 'list');
  await requestPlays(target, 'cancel', 6);
  expect(http).not.toHaveBeenCalled();
  const scope = {
    account: JSON.stringify([connection.id, connection.gitlabUrl, null]),
    gitlabUrl: 'https://gitlab.test/self-hosted',
    projectId: 4,
    projectPath: 'demo/git',
    pipelineId: 5,
  };
  expect(native.request.mock.calls).toEqual([
    [{ ...scope, operation: 'add', jobId: 6, token: connection.gitToken }],
    [{ ...scope, operation: 'list' }],
    [{ ...scope, operation: 'cancel', jobId: 6 }],
  ]);
});

it('restores the queue for all current Android accounts and retires old credential revisions', async () => {
  const { connectScheduledPlays } = await import('./transport');
  const items = observable.box([connection]);
  const disconnect = connectScheduledPlays({
    get connections() {
      return items.get();
    },
  });
  items.set([
    { ...connection, gitToken: 'new', credentialsRevision: 'rotated' },
  ]);
  items.set([]);
  disconnect?.();
  items.set([connection]);
  expect(native.syncAccounts.mock.calls).toEqual([
    [
      {
        accounts: [JSON.stringify([connection.id, connection.gitlabUrl, null])],
      },
    ],
    [
      {
        accounts: [
          JSON.stringify([connection.id, connection.gitlabUrl, 'rotated']),
        ],
      },
    ],
    [{ accounts: [] }],
  ]);
});

it('keeps desktop requests local and forgets the old account only on removal or rotation', async () => {
  native.platform = 'web';
  const http = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({ jobs: [], errors: [] }),
  );
  vi.stubGlobal('fetch', http);
  const { requestPlays, connectScheduledPlays } = await import('./transport');
  const items = observable.box([connection]);
  const disconnect = connectScheduledPlays({
    get connections() {
      return items.get();
    },
  });
  await requestPlays(target, 'add', 6);
  items.set([{ ...connection, jiraUrl: 'https://jira.test' }]);
  expect(http).toHaveBeenCalledTimes(1);
  items.set([]);
  disconnect?.();
  expect(http).toHaveBeenCalledTimes(2);
  for (const [index, [url, init]] of http.mock.calls.entries()) {
    expect(url).toBe('/githome-api/scheduled-plays');
    expect(init.keepalive).toBe(true);
    expect(new Headers(init.headers).get('PRIVATE-TOKEN')).toBe(
      connection.gitToken,
    );
    expect(String(init.body)).not.toContain(connection.gitToken);
    expect(JSON.parse(String(init.body))).toMatchObject({
      gitlabUrl: 'https://gitlab.test/self-hosted',
      operation: index === 0 ? 'add' : 'forget',
    });
  }
  expect(native.request).not.toHaveBeenCalled();
});
