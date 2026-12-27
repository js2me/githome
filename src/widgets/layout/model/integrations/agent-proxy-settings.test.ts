import { observable, runInAction } from '@xmob/core';
import { describe, expect, it, vi } from 'vitest';
import type { ForgeConnection } from '@/shared/api/forge/connection';
import type {
  AgentProxyCredential,
  AgentProxyGrant,
  GitHomeAgentProxyApi,
} from '@/shared/lib/agent-proxy/types';
import { AgentProxySettings } from './agent-proxy-settings';

const connection: ForgeConnection = {
  id: 'account-1',
  provider: 'github',
  gitToken: 'provider-secret',
};
const grant: AgentProxyGrant = {
  id: 'grant-1',
  connectionId: connection.id,
  provider: 'github',
  label: 'GitHub',
  mode: 'read',
  baseUrl: 'http://127.0.0.1:12345/v1/grant-1',
};
const credential: AgentProxyCredential = { grant, token: 'local-agent-token' };

function setup() {
  const connections = observable.box([connection]);
  const desktop = {
    list: vi.fn<GitHomeAgentProxyApi['list']>().mockResolvedValue([grant]),
    create: vi
      .fn<GitHomeAgentProxyApi['create']>()
      .mockResolvedValue(credential),
    revoke: vi
      .fn<GitHomeAgentProxyApi['revoke']>()
      .mockResolvedValue(undefined),
    syncConnections: vi
      .fn<GitHomeAgentProxyApi['syncConnections']>()
      .mockResolvedValue(undefined),
  } satisfies GitHomeAgentProxyApi;
  const model = new AgentProxySettings(
    {
      get activeForgeItem() {
        return connections.get()[0] ?? null;
      },
      get allConnections() {
        return connections.get();
      },
      connectionOptions: [{ id: connection.id, label: 'GitHub · 1' }],
    },
    desktop,
  );
  return { model, desktop, connections };
}

describe('agent API settings', () => {
  it('only reveals tokens from creation and defaults to read-only', async () => {
    const { model, desktop } = setup();
    expect(model.activeLabel).toBe('GitHub · 1');
    desktop.list.mockResolvedValueOnce([]);
    await model.load();
    expect(model.credential).toBeUndefined();
    await model.create();
    expect(desktop.create).toHaveBeenCalledWith(connection, 'read');
    expect(model.credential).toEqual(credential);
    model.close();
    await model.load();
    expect(model.credential).toBeUndefined();
    expect(model.grants).toEqual([grant]);
    await model.revoke(grant.id);
    expect(desktop.revoke).toHaveBeenCalledWith(grant.id);
    expect(model.grants).toEqual([]);
  });

  it('does not retain write mode when the settings dialog closes', async () => {
    const { model, desktop } = setup();
    model.setMode('write');
    model.close();
    expect(model.mode).toBe('read');
    model.setMode('write');
    await model.create();
    expect(desktop.create).toHaveBeenCalledWith(connection, 'write');
    expect(model.mode).toBe('read');
  });

  it('revokes an unseen token if the dialog was closed before creation returned', async () => {
    const { model, desktop } = setup();
    let finish!: (value: AgentProxyCredential) => void;
    desktop.create.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const creating = model.create();
    model.close();
    finish(credential);
    await creating;
    expect(desktop.revoke).toHaveBeenCalledWith(grant.id);
    expect(model.credential).toBeUndefined();
  });

  it('immediately hides a revealed token when the connection changes', async () => {
    const { model, connections } = setup();
    await model.create();
    expect(model.credential).toEqual(credential);
    runInAction(() =>
      connections.set([{ ...connection, credentialsRevision: 'changed' }]),
    );
    expect(model.credential).toBeUndefined();
  });
});
