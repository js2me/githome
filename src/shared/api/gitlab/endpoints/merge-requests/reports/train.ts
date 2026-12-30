import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { gitlabPost } from '../../../client';
import type { GitLabMergeRequestDC } from '../../../data-contracts';
import { fetchPaginatedItems } from '../../../fetch-paginated-items';
import { getMergeOptions } from '../lifecycle/merge-options';
import {
  checkId,
  ReportError,
  type ReportScope,
  verifyReportHead,
} from './scope';

export interface TrainEntry {
  id: number;
  target_branch: string;
  status: 'idle' | 'fresh' | 'stale';
  merge_request: { id: number; iid: number; project_id: number; title: string };
  pipeline?: {
    id: number;
    project_id: number;
    status: string;
    web_url?: string;
  } | null;
  user?: { name?: string; username?: string };
}
export function sortedTrain(scope: ReportScope, entries: TrainEntry[]) {
  const { project, mr } = scope;
  const found = new Set<number>();
  for (const row of entries) {
    const request = row?.merge_request;
    if (
      !checkId(row?.id) ||
      row.target_branch !== mr.target_branch ||
      !['idle', 'fresh', 'stale'].includes(row.status) ||
      !checkId(request?.id) ||
      !checkId(request.iid) ||
      typeof request.title !== 'string' ||
      request.project_id !== project.id ||
      (request.iid === mr.iid) !== (request.id === mr.id) ||
      found.has(request.iid) ||
      (row.pipeline &&
        (!checkId(row.pipeline.id) ||
          !checkId(row.pipeline.project_id) ||
          typeof row.pipeline.status !== 'string'))
    )
      throw new ReportError('invalid');
    found.add(request.iid);
  }
  // GitLab 19.7 specifies ascending entry IDs for positions in a branch's active train.
  const ordered = [...entries].sort((a, b) => a.id - b.id);
  const index = ordered.findIndex((row) => row.merge_request.id === mr.id);
  return { ordered, index };
}
export async function loadTrain(scope: ReportScope, signal: AbortSignal) {
  const { connection, project, mr } = scope;
  signal.throwIfAborted();
  const entries = await fetchPaginatedItems<TrainEntry>(
    connection,
    `/projects/${project.id}/merge_trains/${encodeURIComponent(mr.target_branch)}`,
    { scope: 'active', sort: 'asc' },
    signal,
    undefined,
    'no-store',
  );
  await verifyReportHead(scope, signal);
  return sortedTrain(scope, entries);
}

export function pipelineLink(connectionUrl: string, entry: TrainEntry) {
  const pipeline = entry.pipeline;
  if (!pipeline?.web_url) return;
  try {
    const url = new URL(pipeline.web_url);
    if (
      url.origin !== new URL(connectionUrl).origin ||
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      !url.pathname.endsWith(`/-/pipelines/${pipeline.id}`)
    )
      return;
    return url.origin + url.pathname;
  } catch {
    return;
  }
}

export async function removeFromTrain(
  scope: ReportScope,
  expectedId: number | undefined,
  currentUserId: number | null,
  signal: AbortSignal,
  isCurrent: () => boolean,
) {
  const { connection, project, mr } = scope;
  const [train, options] = await Promise.all([
    loadTrain(scope, signal),
    getMergeOptions(connection, project.path_with_namespace, mr.iid, signal),
  ]);
  signal.throwIfAborted();
  if (
    !isCurrent() ||
    options.mergeOngoing ||
    !options.autoMergeEnabled ||
    options.diffHeadSha !== mr.sha ||
    (expectedId !== undefined && train.ordered[train.index]?.id !== expectedId)
  )
    throw new LocalizedError('mrReports.stale');
  if (
    !options.userPermissions.canMerge &&
    (!currentUserId || mr.author?.id !== currentUserId)
  )
    throw new LocalizedError('mrReports.denied');
  const updated = await gitlabPost<GitLabMergeRequestDC>(
    connection,
    `/projects/${project.id}/merge_requests/${mr.iid}/cancel_auto_merge`,
    {},
    signal,
  );
  if (
    updated?.project_id !== project.id ||
    updated.iid !== mr.iid ||
    updated.id !== mr.id ||
    updated.merge_when_pipeline_succeeds !== false ||
    updated.sha !== mr.sha
  )
    throw new LocalizedError('mrReports.cancelUncertain');
  return { merge_when_pipeline_succeeds: false };
}
