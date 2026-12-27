import { compareStructural, reaction } from '@xmob/core';
import type { GitHomeAgentProxyApi } from '@/shared/lib/agent-proxy/types';
import type { SettingsStore } from '@/shared/lib/gitlab/connection/settings';

export function connectAgentProxyConnections(
  settings: Pick<SettingsStore, 'allConnections'>,
  proxy: Pick<GitHomeAgentProxyApi, 'syncConnections'> | undefined,
) {
  if (!proxy) return;
  return reaction(
    () =>
      settings.allConnections.map(({ id, credentialsRevision }) => ({
        id,
        credentialsRevision,
      })),
    (connections) => void proxy.syncConnections(connections).catch(() => {}),
    { equals: compareStructural, fireImmediately: true },
  );
}
