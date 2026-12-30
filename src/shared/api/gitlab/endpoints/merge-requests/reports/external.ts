import { gitlabFetch } from '../../../client';
import { fetchPaginatedItems } from '../../../fetch-paginated-items';
import { getProject } from '../../projects/get-project';
import {
  checkId,
  developerAccess,
  ReportError,
  type ReportScope,
  verifyReportHead,
  writable,
} from './scope';

export interface ExternalCheck {
  id: number;
  name: string;
  external_url?: string;
  status: 'passed' | 'failed' | 'pending';
}

const checksPath = ({ project, mr }: ReportScope) =>
  `/projects/${project.id}/merge_requests/${mr.iid}/status_checks`;

export function serviceHost(item: ExternalCheck) {
  if (!item.external_url) return;
  try {
    const url = new URL(item.external_url);
    if (
      ['https:', 'http:'].includes(url.protocol) &&
      !url.username &&
      !url.password
    )
      return url.host;
  } catch {
    return;
  }
}

export async function loadExternal(scope: ReportScope, signal: AbortSignal) {
  const { connection, project } = scope;
  signal.throwIfAborted();
  const items = await fetchPaginatedItems<ExternalCheck>(
    connection,
    checksPath(scope),
    {},
    signal,
    undefined,
    'no-store',
  );
  if (
    items.some(
      (item) =>
        !checkId(item?.id) ||
        typeof item.name !== 'string' ||
        !item.name.trim() ||
        !['passed', 'pending', 'failed'].includes(item.status),
    )
  )
    throw new ReportError('invalid');
  const [fresh] = await Promise.all([
    getProject(connection, project.id, signal, 'no-store'),
    verifyReportHead(scope, signal),
  ]);
  signal.throwIfAborted();
  if (
    fresh.id !== project.id ||
    fresh.path_with_namespace !== project.path_with_namespace
  )
    throw new ReportError('stale');
  return { items, canRetry: developerAccess(fresh) && writable(fresh) };
}

export async function retryExternal(
  scope: ReportScope,
  expected: ExternalCheck,
  signal: AbortSignal,
  isCurrent: () => boolean,
) {
  if (expected.status !== 'failed' || !checkId(expected.id))
    throw new ReportError('changed');
  const { items, canRetry } = await loadExternal(scope, signal);
  if (!canRetry) throw new ReportError('denied');
  const latest = items.find((item) => item.id === expected.id);
  if (
    latest?.status !== 'failed' ||
    latest.name !== expected.name ||
    latest.external_url !== expected.external_url
  )
    throw new ReportError('changed');
  signal.throwIfAborted();
  if (!isCurrent()) throw new ReportError('stale');
  // The GitLab retry endpoint accepts no SHA or result. A 202 only means
  // GitLab accepted the request, so subsequent status must come from a read.
  const response = await gitlabFetch(
    scope.connection,
    `${checksPath(scope)}/${latest.id}/retry`,
    signal,
    { method: 'POST', cache: 'no-store' },
  ).catch((error) => {
    if (
      error instanceof Error &&
      'status' in error &&
      typeof error.status === 'number' &&
      error.status < 500
    )
      throw error;
    throw new ReportError('uncertain');
  });
  if (response.status !== 202) throw new ReportError('uncertain');
}
