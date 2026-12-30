import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  buildGitlabRequestHeaders,
  resolveGitlabRequestUrl,
} from '../../../client';
import { positive } from '../../merge-requests/approval-rules/contracts';
import { keyFor, type PlanningScope, parentScope } from '../planning/scope';
import {
  changed,
  denied,
  type MilestoneChange,
  type MilestoneReport,
  same,
  uncertain,
} from './contracts';
import { fields } from './normalize';
import { checkDescendants, readMilestones } from './read';
import { prepare, type Request } from './request';

function verifyStatus(status: number, method: Request['method']) {
  if ([401, 403].includes(status)) throw denied();
  if ([404, 409, 412].includes(status)) throw changed();
  if (status === 429) throw new LocalizedError('resourceLabels.limited');
  if ([400, 405, 422].includes(status))
    throw new LocalizedError('milestones.rejected');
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
  if (data?.id != null && !positive(data.id)) throw uncertain();
  return data?.id as number | undefined;
}
async function verifyPromotion(
  scope: PlanningScope,
  report: MilestoneReport,
  change: MilestoneChange,
  created: number | undefined,
  signal: AbortSignal,
) {
  const parent = report.access.parent;
  if (!parent?.promote || change.type !== 'promote') throw uncertain();
  const inherited = report.items.filter(
    (item) => item.group === parent.id && item.title === change.confirmation,
  );
  if (
    inherited.length !== 1 ||
    inherited[0].id !== (created ?? change.id) ||
    report.items.some(
      (item) =>
        item.own &&
        (item.id === change.id || item.title === change.confirmation),
    )
  )
    throw uncertain();
  const group = await readMilestones(parentScope(scope, parent), signal);
  if (
    report.access.actor !== group.access.actor ||
    !group.items.some(
      (item) =>
        item.own &&
        item.title === change.confirmation &&
        item.id === inherited[0].id,
    )
  )
    throw uncertain();
}
function verify(
  scope: PlanningScope,
  before: MilestoneReport,
  after: MilestoneReport,
  change: MilestoneChange,
  created: number | undefined,
  signal: AbortSignal,
) {
  if (!same(before.access, after.access)) throw uncertain();
  const initial = before.items.find((item) => item.id === change.id);
  if (change.type === 'promote')
    return verifyPromotion(scope, after, change, created, signal);
  if (created !== undefined && change.id !== undefined && change.id !== created)
    throw uncertain();
  const saved = after.items.find((item) => item.id === (change.id ?? created));
  if (change.type === 'delete') {
    if (saved) throw uncertain();
    return;
  }
  if (!saved?.own || (initial && initial.iid !== saved.iid)) throw uncertain();
  if (change.type === 'save') {
    if (!initial && before.items.some((item) => item.id === saved.id))
      throw uncertain();
    if (
      !same(fields(change.fields), fields(saved)) ||
      saved.state !== (initial?.state ?? 'active')
    )
      throw uncertain();
    return;
  }
  if (
    !initial ||
    !same(fields(initial), fields(saved)) ||
    saved.state !== (change.type === 'close' ? 'closed' : 'active')
  )
    throw uncertain();
}
export async function saveMilestone(
  scope: PlanningScope,
  report: MilestoneReport,
  change: MilestoneChange,
  signal: AbortSignal,
  isCurrent: () => boolean = () => true,
) {
  signal.throwIfAborted();
  const target = { ...scope, connection: { ...scope.connection } };
  const stamp = JSON.stringify([report, change]);
  const key = keyFor(target, 'milestones');
  const current = () =>
    isCurrent() &&
    report.access.key === key &&
    keyFor(scope, 'milestones') === key &&
    scope.connection.gitToken === target.connection.gitToken &&
    stamp === JSON.stringify([report, change]);
  if (!current()) throw changed();
  const request = prepare(target, report, change);
  if (request.uniqueTitle)
    await checkDescendants(target, request.uniqueTitle, signal);
  const fresh = await readMilestones(target, signal);
  const initial = report.items.find((item) => item.id === change.id);
  const latest = fresh.items.find((item) => item.id === change.id);
  signal.throwIfAborted();
  if (
    !current() ||
    !same(report.access, fresh.access) ||
    !same(initial, latest) ||
    !same(request, prepare(target, fresh, change))
  )
    throw changed();
  const created = await send(target, request, signal);
  try {
    if (!current()) throw uncertain();
    const saved = await readMilestones(target, signal);
    await verify(target, fresh, saved, change, created, signal);
    if (!current()) throw uncertain();
    return saved;
  } catch {
    throw uncertain();
  }
}
