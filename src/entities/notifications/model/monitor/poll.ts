import type { Read } from '@/shared/api/gitlab/endpoints/notifications/read';
import type { NotificationMessage } from '@/shared/lib/notifications/contracts';
import type { Subscription } from '../subscription';
import { type RequestSnapshot, readRequests } from './merge-requests';
import { type PipelineSnapshot, readPipelines } from './pipelines';

export interface Snapshot {
  merge?: RequestSnapshot;
  ci?: PipelineSnapshot;
}

export interface Change {
  iid?: number;
  pipelineId?: number;
  jobId?: number;
  labels: string[];
  text: string;
}

export function* poll(
  subscription: Subscription,
  previous: Snapshot,
): Read<{
  snapshot: Snapshot;
  changes: Change[];
}> {
  const snapshot: Snapshot = {};
  const changes: Change[] = [];
  if (subscription.events.length)
    snapshot.merge = yield* readRequests(subscription, previous.merge, changes);
  if (subscription.rules.length)
    snapshot.ci = yield* readPipelines(subscription, previous.ci, changes);
  return { snapshot, changes };
}

export function messageFor(
  { projectId, connectionId, revision, path }: Subscription,
  { iid, pipelineId, jobId, labels, text }: Change,
  names: Record<string, string>,
): NotificationMessage {
  const id = iid ? `!${iid}` : `#${pipelineId}`;
  const description = labels
    .map((label) => (typeof names[label] === 'string' ? names[label] : label))
    .join(', ');
  return {
    title: `${path} ${id}`.slice(0, 180),
    body: `${description} · ${text}`.replace(/[\r\n]+/g, ' ').slice(0, 280),
    target: { connectionId, revision, projectId, iid, pipelineId, jobId },
  };
}
