import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  buildGitlabRequestHeaders,
  resolveGitlabRequestUrl,
} from '../../../client';
import { positive } from '../../merge-requests/approval-rules/contracts';
import { keyFor, type PlanningScope } from '../planning/scope';
import {
  type Badge,
  type BadgeChange,
  type BadgeReport,
  basePath,
  changed,
  denied,
  invalid,
  same,
  uncertain,
} from './contracts';
import { readBadges } from './read';
import { fields } from './urls';

interface Request {
  method: 'POST' | 'PUT' | 'DELETE';
  path: string;
  body?: string;
}
export function prepare(
  scope: PlanningScope,
  report: BadgeReport,
  change: BadgeChange,
): Request {
  const item = report.items.find((entry) => entry.id === change.id);
  if (change.id !== undefined && !item) throw changed();
  if (
    item
      ? !item.own || !item.fields || !report.access.manage
      : !report.access.create
  )
    throw denied();
  const path = basePath(scope) + (item ? `/${item.id}` : '');
  if (change.type === 'delete') {
    if (!item || change.confirmation !== (item.name || `#${item.id}`))
      throw invalid();
    return { method: 'DELETE', path };
  }
  if (change.type !== 'save' || change.confirmed !== true) throw invalid();
  const next = fields(change.fields);
  if (same(item?.fields, next)) throw invalid();
  const body = JSON.stringify({
    ...(next.name !== (item?.name ?? '') && { name: next.name }),
    ...(next.link !== item?.fields?.link && { link_url: next.link }),
    ...(next.image !== item?.fields?.image && { image_url: next.image }),
  });
  return { method: item ? 'PUT' : 'POST', path, body };
}
function verifyStatus(status: number, method: Request['method']) {
  if ([401, 403].includes(status)) throw denied();
  if ([404, 409, 412].includes(status)) throw changed();
  if (status === 429) throw new LocalizedError('resourceLabels.limited');
  if ([400, 405, 422].includes(status))
    throw new LocalizedError('badges.rejected');
  if (
    status === 200 ||
    (method === 'POST' && status === 201) ||
    (method === 'DELETE' && status === 204)
  )
    return;
  throw uncertain();
}
async function send(
  scope: PlanningScope,
  request: Request,
  signal: AbortSignal,
) {
  const { connection } = scope;
  const response = await fetch(
    resolveGitlabRequestUrl(connection.gitlabUrl, `/api/v4${request.path}`),
    {
      method: request.method,
      headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
        'PRIVATE-TOKEN': connection.gitToken,
        ...(request.body && { 'Content-Type': 'application/json' }),
      }),
      body: request.body,
      signal,
      cache: 'no-store',
      redirect: 'error',
    },
  ).catch(() => {
    throw uncertain();
  });
  verifyStatus(response.status, request.method);
  if (request.method === 'DELETE') return;
  const data = await response.json().catch(() => undefined);
  if (!positive(data?.id)) throw uncertain();
  return data.id as number;
}
function verify(
  before: BadgeReport,
  after: BadgeReport,
  change: BadgeChange,
  id?: number,
) {
  if (!same(before.access, after.access)) throw uncertain();
  if (change.type === 'delete') {
    if (after.items.some((row) => row.id === change.id)) throw uncertain();
    return;
  }
  if (
    change.id === undefined
      ? before.items.some((item) => item.id === id)
      : id !== change.id
  )
    throw uncertain();
  const saved = after.items.find((item) => item.id === id);
  if (!saved?.own || !same(saved.fields, fields(change.fields)))
    throw uncertain();
}
// Rendered URLs can change with every new commit or tag; compare the actual
// definitions and ownership only.
function revision(item?: Badge) {
  return item && [item.id, item.own, item.fields];
}
export async function saveBadge(
  scope: PlanningScope,
  report: BadgeReport,
  change: BadgeChange,
  signal: AbortSignal,
  isCurrent: () => boolean = () => true,
) {
  signal.throwIfAborted();
  const target = { ...scope, connection: { ...scope.connection } };
  const stamp = JSON.stringify([report, change]);
  const key = keyFor(target, 'badges');
  const current = () =>
    isCurrent() &&
    report.access.key === key &&
    keyFor(scope, 'badges') === key &&
    scope.connection.gitToken === target.connection.gitToken &&
    stamp === JSON.stringify([report, change]);
  if (!current()) throw changed();
  const request = prepare(target, report, change);
  const fresh = await readBadges(target, signal);
  const initial = report.items.find((item) => item.id === change.id);
  const latest = fresh.items.find((item) => item.id === change.id);
  signal.throwIfAborted();
  if (
    !current() ||
    !same(report.access, fresh.access) ||
    !same(revision(initial), revision(latest)) ||
    !same(request, prepare(target, fresh, change))
  )
    throw changed();
  const id = await send(target, request, signal);
  try {
    if (!current()) throw uncertain();
    const saved = await readBadges(target, signal);
    verify(fresh, saved, change, id);
    if (!current()) throw uncertain();
    return saved;
  } catch {
    throw uncertain();
  }
}
