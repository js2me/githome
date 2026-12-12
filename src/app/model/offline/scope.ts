import type { QueryKey } from '@tanstack/query-core';
import type { ForgeConnection } from '@/shared/api/forge/connection';

const gitlabResources = new Set([
  'gitlab-avatar',
  'gitlab-markdown',
  'gitlab-current-user',
  'gitlab-project-details',
  'gitlab-rest',
  'frecent-projects',
  'group-contents',
  'group-overview',
  'project-labels',
  'merge-request-detail',
  'merge-request-metadata',
  'merge-request-versions',
  'merge-request-changes',
  'merge-request-diff-stats',
  'merge-request-discussion-file',
  'merge-request-file',
  'merge-request-environments',
  'mr-jira-links',
  'pipeline-jobs',
  'pipeline-graph-metadata',
  'pipeline-stage-statuses',
  'pipeline-stage-order',
  'pipeline-users',
  'pipeline-merge-request-details',
  'project-environments',
  'deployment-history',
]);

export function accountScope(account: ForgeConnection) {
  return JSON.stringify(
    account.gitlabUrl !== undefined
      ? [
          account.id,
          account.gitlabUrl.trim(),
          account.credentialsRevision ?? null,
        ]
      : [account.provider, account.id, account.credentialsRevision ?? null],
  );
}

// Only known account-scoped reads. Generic fetch keys can include authorization headers.
export function queryScope(key: QueryKey) {
  const [kind, provider] = key;
  if (kind === 'repository-files') {
    if (provider === 'forge') return queryScope(key.slice(1));
    if (provider === 'gitlab') return JSON.stringify(key.slice(2, 5));
  }
  if (kind === 'inbox-statuses' || kind === 'merge-request-list')
    return JSON.stringify(key.slice(2, 5));
  if (
    kind === 'forge' ||
    (typeof kind === 'string' && gitlabResources.has(kind))
  )
    return JSON.stringify(key.slice(1, 4));
  return null;
}
