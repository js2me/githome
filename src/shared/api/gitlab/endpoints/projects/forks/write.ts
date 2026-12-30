import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  buildGitlabRequestHeaders,
  resolveGitlabRequestUrl,
} from '../../../client';
import {
  canChangeTarget,
  canDetach,
  canLink,
  canSync,
  changed,
  denied,
  type ForkChange,
  type ForkReport,
  type ForkScope,
  scopeKey,
  uncertain,
  validBranch,
} from './contracts';
import { readFork } from './read';
import { checkSource } from './source';

const syncMutation = `mutation ProjectSyncFork($input: ProjectSyncForkInput!) {
  projectSyncFork(input:$input) { details { isSyncing hasConflicts } errors }
}`;

interface Request {
  method: 'DELETE' | 'POST' | 'PUT';
  path: string;
  body?: Record<string, unknown>;
  date?: string;
}
function prepare(
  scope: ForkScope,
  report: ForkReport,
  change: ForkChange,
  date?: string,
): Request {
  const path = `/api/v4/projects/${scope.id}`;
  if (report.key !== scopeKey(scope)) throw changed();
  switch (change.type) {
    case 'sync':
      if (
        !canSync(report) ||
        !validBranch(report.branch) ||
        change.confirmed !== true
      )
        throw denied();
      return {
        path: '/api/graphql',
        method: 'POST',
        body: {
          query: syncMutation,
          variables: {
            input: { projectPath: scope.fullPath, targetBranch: report.branch },
          },
        },
      };
    case 'detach':
      if (!canDetach(report) || change.confirmation !== scope.fullPath)
        throw denied();
      return { path: `${path}/fork`, method: 'DELETE', date };
    case 'link':
      if (!canLink(report) || change.confirmation !== scope.fullPath)
        throw denied();
      return { path: `${path}/fork/${change.source.id}`, method: 'POST' };
    case 'default':
      if (
        !canChangeTarget(report) ||
        change.confirmed !== true ||
        typeof change.self !== 'boolean' ||
        change.self === report.targetSelf
      )
        throw denied();
      return {
        path,
        method: 'PUT',
        body: { mr_default_target_self: change.self },
      };
  }
}
const rejected = () => new LocalizedError('forks.rejected');
function verifyResponse(response: Response, change: ForkChange) {
  if ([401, 403].includes(response.status)) throw denied();
  if ([304, 404, 409, 412].includes(response.status)) throw changed();
  if (response.status === 429) throw new LocalizedError('forks.limited');
  if ([400, 405, 422].includes(response.status)) throw rejected();
  const expected =
    change.type === 'detach' ? 204 : change.type === 'link' ? 201 : 200;
  if (response.status !== expected) throw uncertain();
}
async function verifySync(response: Response) {
  const payload = await response.json();
  if (payload?.errors?.length) throw rejected();
  const result = payload?.data?.projectSyncFork;
  if (!Array.isArray(result?.errors)) throw uncertain();
  if (result.errors.length) {
    if (result.details?.hasConflicts === true)
      throw new LocalizedError('forks.conflict');
    if (result.details?.isSyncing === true)
      throw new LocalizedError('forks.busy');
    if (
      result.errors.some(
        (e: unknown) => typeof e === 'string' && e.includes('too many times'),
      )
    )
      throw new LocalizedError('forks.limited');
    throw rejected();
  }
  // This only acknowledges an async request. A reply without readable details
  // can indicate insufficient fine-grained token scopes, not a completed sync.
  if (typeof result.details?.isSyncing !== 'boolean') throw uncertain();
}
async function verifyWrite(
  scope: ForkScope,
  change: ForkChange,
  response: Response,
) {
  verifyResponse(response, change);
  if (change.type === 'sync') return verifySync(response);
  if (change.type === 'detach') return;
  const project = await response.json();
  if (
    project?.id !== scope.id ||
    project?.path_with_namespace !== scope.fullPath
  )
    throw uncertain();
  if (
    change.type === 'default' &&
    project.mr_default_target_self !== change.self
  )
    throw uncertain();
  if (
    change.type === 'link' &&
    project.forked_from_project?.id !== change.source.id
  )
    throw uncertain();
}

export function syncProgress(previous: ForkReport, current: ForkReport) {
  const before = previous.comparison;
  const after = current.comparison;
  if (
    !before ||
    !after ||
    previous.actor !== current.actor ||
    current.key !== previous.key ||
    current.source?.id !== previous.source?.id ||
    current.source?.fullPath !== previous.source?.fullPath ||
    current.branch !== previous.branch ||
    after.sourceBranch !== before.sourceBranch
  )
    throw uncertain();
  if (after.isSyncing) return 'busy';
  if (after.hasConflicts) return 'conflict';
  if (
    after.behind === 0 &&
    after.targetSha !== before.targetSha &&
    after.sourceSha === before.sourceSha &&
    (before.ahead > 0 || after.targetSha === before.sourceSha)
  )
    return 'synced';
  // The job may not have started, or GitLab may have failed without a conflict.
  return 'pending';
}
function verifyResult(
  previous: ForkReport,
  current: ForkReport,
  change: ForkChange,
) {
  if (
    current.actor !== previous.actor ||
    current.key !== previous.key ||
    !current.active
  )
    throw uncertain();
  if (change.type === 'sync') return syncProgress(previous, current);
  if (change.type === 'detach' && (current.forked || current.source))
    throw uncertain();
  if (
    change.type === 'link' &&
    (!current.forked ||
      current.source?.id !== change.source.id ||
      current.source?.fullPath !== change.source.fullPath)
  )
    throw uncertain();
  if (
    change.type === 'default' &&
    (current.targetSelf !== change.self ||
      current.source?.id !== previous.source?.id ||
      current.source?.fullPath !== previous.source?.fullPath)
  )
    throw uncertain();
  return 'saved';
}

export async function saveFork(
  scope: ForkScope,
  report: ForkReport,
  change: ForkChange,
  signal: AbortSignal,
  isCurrent: () => boolean = () => true,
) {
  signal.throwIfAborted();
  if (!isCurrent()) throw changed();
  const original = JSON.stringify([report, change]);
  const target = { ...scope, connection: { ...scope.connection } };
  const valid = () =>
    isCurrent() &&
    scopeKey(target) === scopeKey(scope) &&
    target.connection.gitToken === scope.connection.gitToken &&
    JSON.stringify([report, change]) === original;
  prepare(target, report, change);
  if (change.type === 'link') {
    const checked = await checkSource(
      target,
      report,
      change.source.fullPath,
      signal,
    );
    if (
      checked.id !== change.source.id ||
      checked.visibility !== change.source.visibility
    )
      throw changed();
  }
  const { report: fresh, date } = await readFork(target, report.branch, signal);
  signal.throwIfAborted();
  if (!valid() || JSON.stringify(fresh) !== JSON.stringify(report))
    throw changed();
  const request = prepare(target, fresh, change, date);
  const { connection } = target;
  try {
    const response = await fetch(
      resolveGitlabRequestUrl(connection.gitlabUrl, request.path),
      {
        method: request.method,
        signal,
        redirect: 'error',
        headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
          'PRIVATE-TOKEN': connection.gitToken,
          ...(request.body && { 'Content-Type': 'application/json' }),
          ...(request.date && { 'If-Unmodified-Since': request.date }),
        }),
        body: request.body && JSON.stringify(request.body),
      },
    );
    await verifyWrite(target, change, response);
    const result = await readFork(target, fresh.branch, signal).catch(() => {
      throw uncertain();
    });
    if (!valid()) throw uncertain();
    const outcome = verifyResult(fresh, result.report, change);
    return { outcome, report: result.report };
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof LocalizedError && error.key.startsWith('forks.'))
      throw error;
    throw uncertain();
  }
}
