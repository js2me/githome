import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';

export const mergeEvents = [
  'opened',
  'reopened',
  'ready',
  'commits',
  'merged',
  'closed',
] as const;
export const reviewEvents = [
  'assigned',
  'requested',
  'comment',
  'reply',
  'approved',
  'unapproved',
  'changes',
] as const;
const finalStatuses = ['success', 'failed', 'canceled'] as const;
export const jobEvents = ['finished', ...finalStatuses] as const;
export const pipelineEvents = [
  'started',
  'changed',
  ...finalStatuses,
  'manual',
] as const;
export const sources = [
  'all',
  'branch',
  'allTags',
  'tag',
  'tagPattern',
  'mr',
] as const;

export type MergeEvent =
  | (typeof mergeEvents)[number]
  | (typeof reviewEvents)[number];
export type CiEvent =
  | (typeof pipelineEvents)[number]
  | (typeof jobEvents)[number];
export type CiSource = (typeof sources)[number];
export type MergeScope = 'all' | 'mine' | 'reviewer';

export function requiresRef(source: CiSource) {
  return source === 'branch' || source === 'tag' || source === 'tagPattern';
}

export interface CiRule {
  id: string;
  source: CiSource;
  ref: string;
  job: string;
  events: CiEvent[];
}

export interface Subscription {
  connectionId: string;
  revision: string;
  projectId: number;
  path: string;
  scope: MergeScope;
  events: MergeEvent[];
  rules: CiRule[];
}

export function emptySubscription(
  connection: GitLabConnection,
  projectId: number,
  path: string,
): Subscription {
  return {
    connectionId: connection.id,
    revision: connection.credentialsRevision ?? '',
    projectId,
    path,
    scope: 'all',
    events: [],
    rules: [],
  };
}

export function sameProject(
  item: Pick<Subscription, 'connectionId' | 'revision' | 'projectId'>,
  connection: GitLabConnection,
  projectId: number,
) {
  return (
    item.connectionId === connection.id &&
    item.revision === (connection.credentialsRevision ?? '') &&
    item.projectId === projectId
  );
}
