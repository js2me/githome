import { Capacitor, registerPlugin } from '@capacitor/core';
import { compareStructural, reaction } from '@xmob/core';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { SettingsStore } from '@/shared/lib/gitlab/connection/settings';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import type { PlayTarget } from './scheduled-job-plays';

export interface QueueState {
  jobs: { id: number; playing: boolean }[];
  errors: string[];
}

interface QueueRequest {
  operation: 'list' | 'add' | 'cancel';
  projectId: number;
  projectPath: string;
  pipelineId: number;
  jobId?: number;
}

interface AndroidPlays {
  request(
    options: QueueRequest & {
      account: string;
      gitlabUrl: string;
      token?: string;
    },
  ): Promise<QueueState>;
  syncAccounts(options: { accounts: string[] }): Promise<void>;
}

const android =
  Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
    ? registerPlugin<AndroidPlays>('ScheduledPlays')
    : undefined;

export const hasBackgroundPlays =
  !!android || import.meta.env.DEV || import.meta.env.VITE_ELECTRON === true;

const accountKey = (connection: GitLabConnection) =>
  JSON.stringify(gitlabConnectionKey(connection));

async function serverRequest(
  connection: GitLabConnection,
  request: QueueRequest | { operation: 'forget' },
  signal?: AbortSignal,
): Promise<QueueState> {
  const response = await fetch('/githome-api/scheduled-plays', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'PRIVATE-TOKEN': connection.gitToken,
    },
    body: JSON.stringify({
      ...request,
      gitlabUrl: normalizeGitlabBaseUrl(connection.gitlabUrl),
      account: accountKey(connection),
    }),
    keepalive: request.operation !== 'list',
    redirect: 'error',
    signal,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export function requestPlays(
  target: PlayTarget,
  operation: QueueRequest['operation'],
  jobId?: number,
  signal?: AbortSignal,
): Promise<QueueState> {
  const { projectId, projectPath, pipelineId, connection } = target;
  const request = { operation, projectId, projectPath, pipelineId, jobId };
  if (android) {
    return android.request({
      ...request,
      account: accountKey(connection),
      gitlabUrl: normalizeGitlabBaseUrl(connection.gitlabUrl),
      token: operation === 'add' ? connection.gitToken : undefined,
    });
  }
  return serverRequest(connection, request, signal);
}

// Switching tabs/accounts keeps the queue. Removing or replacing credentials retires it.
export function connectScheduledPlays(
  settings: Pick<SettingsStore, 'connections'>,
) {
  if (!hasBackgroundPlays) return;
  return reaction(
    () => settings.connections,
    (connections, previous) => {
      const accounts = connections.map(accountKey);
      if (android) {
        void android.syncAccounts({ accounts }).catch(() => {});
        return;
      }
      for (const connection of previous ?? []) {
        if (!accounts.includes(accountKey(connection)))
          void serverRequest(connection, { operation: 'forget' }).catch(
            () => {},
          );
      }
    },
    { fireImmediately: true, equals: compareStructural },
  );
}
