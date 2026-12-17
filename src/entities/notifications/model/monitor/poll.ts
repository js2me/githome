import type { Read } from '@/shared/api/gitlab/endpoints/notifications/read';
import type { NotificationMessage } from '@/shared/lib/notifications/contracts';
import type { Subscription } from '../subscription';
import { addCommitSubjects } from './commits';
import { type RequestSnapshot, readRequests } from './merge-requests';
import {
  type PipelineSnapshot,
  pipelineLabel,
  readPipelines,
} from './pipelines';

export interface Snapshot {
  merge?: RequestSnapshot;
  ci?: PipelineSnapshot;
}

export interface Change {
  iid?: number;
  pipelineId?: number;
  jobId?: number;
  jobName?: string;
  approvalExpiresAt?: number;
  labels: string[];
  text: string;
  subject?: string;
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
  yield* addCommitSubjects(subscription.projectId, snapshot, changes);
  return { snapshot, changes };
}

function line(parts: (string | undefined)[], limit: number, separator = ' · ') {
  return parts
    .filter(Boolean)
    .map((part) => part?.replace(/[\r\n]+/g, ' '))
    .join(separator)
    .slice(0, limit);
}

export function withoutApproval(change: Change): Change | undefined {
  const labels = change.labels.filter((label) => label !== 'approved');
  if (labels.length) return { ...change, labels, approvalExpiresAt: undefined };
}

export function messageFor(
  { projectId, connectionId, revision, path }: Subscription,
  { iid, pipelineId, jobId, jobName, labels, text, subject }: Change,
  names: Record<string, string>,
): NotificationMessage {
  const description = labels
    .map((label) => (typeof names[label] === 'string' ? names[label] : label))
    .join(', ');
  return {
    title: iid
      ? line([`${path} !${iid}`], 180)
      : line([description, jobName, pipelineLabel(path, text)], 180),
    body: iid
      ? line([description, subject === text ? undefined : subject, text], 280)
      : line([subject, `${path} #${pipelineId}`], 280, '\n'),
    target: { connectionId, revision, projectId, iid, pipelineId, jobId },
  };
}
