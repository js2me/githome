import { observable, runInAction } from '@xmob/core';
import { expect, it, vi } from 'vitest';
import type { ForgeConnection } from '@/shared/api/forge/connection';
import type { GitHomeAgentProxyApi } from '@/shared/lib/agent-proxy/types';
import { connectAgentProxyConnections } from './agent-proxy-connections';

it('synchronizes only credential revisions, then stops on disconnect', () => {
  const item: ForgeConnection = {
    id: 'git',
    gitlabUrl: 'https://gitlab.example.test',
    gitToken: 'secret-provider-token',
  };
  const items = observable.box([item]);
  const syncConnections = vi
    .fn<GitHomeAgentProxyApi['syncConnections']>()
    .mockResolvedValue(undefined);
  const disconnect = connectAgentProxyConnections(
    {
      get allConnections() {
        return items.get();
      },
    },
    { syncConnections },
  );
  expect(syncConnections.mock.calls).toEqual([[[{ id: 'git' }]]]);

  runInAction(() =>
    items.set([{ ...item, jiraUrl: 'https://jira.example.test' }]),
  );
  expect(syncConnections).toHaveBeenCalledTimes(1);
  runInAction(() => items.set([{ ...item, credentialsRevision: 'updated' }]));
  expect(syncConnections).toHaveBeenLastCalledWith([
    { id: 'git', credentialsRevision: 'updated' },
  ]);
  runInAction(() => items.set([]));
  expect(syncConnections).toHaveBeenLastCalledWith([]);
  disconnect?.();
  runInAction(() => items.set([item]));
  expect(syncConnections).toHaveBeenCalledTimes(3);
});
