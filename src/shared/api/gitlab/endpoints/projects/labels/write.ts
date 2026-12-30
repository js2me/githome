import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  buildGitlabRequestHeaders,
  resolveGitlabRequestUrl,
} from '../../../client';
import { parentScope } from '../planning/scope';
import { ensureUnlocked } from './access';
import {
  changed,
  denied,
  keyFor,
  type LabelChange,
  type LabelReport,
  type LabelScope,
  same,
  uncertain,
} from './contracts';
import { fields, revision } from './normalize';
import { labelError, readLabels } from './read';
import { prepare, type Request } from './request';

function verifyStatus(status: number, change: LabelChange) {
  if ([401, 403].includes(status)) throw denied();
  if ([404, 409, 412].includes(status)) throw changed();
  if (status === 429) throw new LocalizedError('resourceLabels.limited');
  if ([400, 405, 422].includes(status))
    throw new LocalizedError('resourceLabels.rejected');
  if (
    status === 200 ||
    (status === 201 &&
      (change.type === 'subscribe' ||
        (change.type === 'save' && !change.id))) ||
    (status === 204 && change.type === 'delete') ||
    (status === 304 && change.type === 'subscribe')
  )
    return;
  throw uncertain();
}
async function send(scope: LabelScope, request: Request, signal: AbortSignal) {
  const { connection } = scope;
  return fetch(
    resolveGitlabRequestUrl(connection.gitlabUrl, `/api/v4${request.path}`),
    {
      method: request.method,
      headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
        'PRIVATE-TOKEN': connection.gitToken,
        ...(request.body && { 'Content-Type': 'application/json' }),
      }),
      body: request.body,
      signal,
      redirect: 'error',
      cache: 'no-store',
    },
  ).catch(() => {
    throw uncertain();
  });
}
function verify(
  scope: LabelScope,
  before: LabelReport,
  after: LabelReport,
  change: LabelChange,
  signal: AbortSignal,
) {
  if (!same(before.access, after.access)) throw uncertain();
  const initial = before.items.find((row) => row.id === change.id);
  const row = after.items.find((item) => item.id === change.id);
  switch (change.type) {
    case 'delete':
      if (row) throw uncertain();
      return;
    case 'promote': {
      const parent = after.access.parent;
      if (!parent?.promote || !row || row.own || row.name !== initial?.name)
        throw uncertain();
      return readLabels(parentScope(scope, parent), signal).then((group) => {
        if (
          group.access.actor !== after.access.actor ||
          !group.items.some(
            (item) => item.own && item.id === row.id && item.name === row.name,
          )
        )
          throw uncertain();
      });
    }
    case 'subscribe':
      if (
        !initial ||
        !same(revision({ ...initial, subscribed: change.value }), revision(row))
      )
        throw uncertain();
      return;
    case 'save': {
      const next = fields(change.fields);
      const saved =
        row ??
        after.items.find(
          (item) =>
            item.name === next.name &&
            item.own &&
            !before.items.some((prev) => prev.id === item.id),
        );
      if (
        !saved?.own ||
        (change.id !== undefined && change.id !== saved.id) ||
        !same(fields(saved), next)
      )
        throw uncertain();
    }
  }
}
export async function saveLabel(
  scope: LabelScope,
  report: LabelReport,
  change: LabelChange,
  signal: AbortSignal,
  isCurrent: () => boolean = () => true,
) {
  signal.throwIfAborted();
  const target = { ...scope, connection: { ...scope.connection } };
  const stamp = JSON.stringify([report, change]);
  const current = () =>
    isCurrent() &&
    report.access.key === keyFor(target) &&
    keyFor(scope) === keyFor(target) &&
    scope.connection.gitToken === target.connection.gitToken &&
    stamp === JSON.stringify([report, change]);
  if (!current()) throw changed();
  const request = prepare(target, report, change);
  const initial = report.items.find((item) => item.id === change.id);
  if (initial && (change.type === 'delete' || change.type === 'promote')) {
    await ensureUnlocked(target, report.access.actor, initial, signal).catch(
      (error) => {
        signal.throwIfAborted();
        throw labelError(error);
      },
    );
    if (!current()) throw changed();
  }
  const fresh = await readLabels(target, signal);
  const latest = fresh.items.find((item) => item.id === change.id);
  signal.throwIfAborted();
  if (
    !current() ||
    !same(report.access, fresh.access) ||
    !same(revision(initial), revision(latest)) ||
    !same(request, prepare(target, fresh, change))
  )
    throw changed();
  const result = await send(target, request, signal);
  verifyStatus(result.status, change);
  // Never retry a mutation. A successful (including 304) subscription response
  // is only accepted if the freshly read state confirms it for the same user.
  try {
    if (!current()) throw uncertain();
    const after = await readLabels(target, signal);
    await verify(target, fresh, after, change, signal);
    if (!current()) throw uncertain();
    return after;
  } catch {
    throw uncertain();
  }
}
