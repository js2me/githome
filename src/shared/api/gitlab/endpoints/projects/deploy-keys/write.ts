import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  buildGitlabRequestHeaders,
  resolveGitlabRequestUrl,
} from '../../../client';
import {
  changed,
  denied,
  duplicate,
  invalid,
  isExpired,
  isId,
  type KeyChange,
  type KeyReport,
  type KeyScope,
  keyFor,
  needsConfirmation,
  pathFor,
  sameKey,
  uncertain,
  validTitle,
} from './contracts';
import { identifyPublicKey, parseKey } from './public';
import { getKey, readKeys } from './read';

interface Request {
  method: 'PUT' | 'POST' | 'DELETE';
  path: string;
  body?: Record<string, unknown>;
}

function find(report: KeyReport, id: number) {
  const entry = report.keys.find((row) => row.id === id);
  if (!entry || !isId(entry.id)) throw changed();
  return entry;
}
async function prepare(
  scope: KeyScope,
  report: KeyReport,
  change: KeyChange,
  confirmation: string,
): Promise<Request> {
  const path = pathFor(scope);
  const before = 'id' in change ? find(report, change.id) : undefined;
  if (needsConfirmation(change, before) && confirmation !== scope.fullPath)
    throw invalid();
  switch (change.kind) {
    case 'add': {
      if (
        !validTitle(change.title) ||
        typeof change.write !== 'boolean' ||
        (change.expires !== null &&
          (!Number.isFinite(Date.parse(change.expires)) || isExpired(change)))
      )
        throw invalid();
      const parsed = await identifyPublicKey(change.key);
      if (parsed.fingerprint !== change.fingerprint) throw changed();
      if (report.keys.some((key) => key.fingerprint === parsed.fingerprint))
        throw duplicate();
      return {
        method: 'POST',
        path,
        body: {
          key: parsed.key,
          title: change.title,
          can_push: change.write,
          ...(change.expires && {
            expires_at: new Date(change.expires).toISOString(),
          }),
        },
      };
    }
    case 'enable': {
      const { previous, source } = change;
      if (!isId(previous.id) || isExpired(previous) || source.id === scope.id)
        throw invalid();
      if (
        report.keys.some(
          (key) =>
            key.id === previous.id || key.fingerprint === previous.fingerprint,
        )
      )
        throw duplicate();
      return { method: 'POST', path: `${path}/${previous.id}/enable` };
    }
    case 'edit': {
      if (
        !before ||
        !validTitle(change.title) ||
        typeof change.write !== 'boolean' ||
        (!before.write && change.write && isExpired(before))
      )
        throw invalid();
      const body = {
        ...(before.title !== change.title && { title: change.title }),
        ...(before.write !== change.write && { can_push: change.write }),
      };
      if (!Object.keys(body).length) throw invalid();
      return { method: 'PUT', path: `${path}/${change.id}`, body };
    }
    case 'remove':
      return { method: 'DELETE', path: `${path}/${change.id}` };
    default:
      throw invalid();
  }
}

async function verifySource(
  scope: KeyScope,
  report: KeyReport,
  change: KeyChange,
  signal: AbortSignal,
) {
  if (change.kind !== 'enable') return;
  const { source, previous } = change;
  const fresh = await readKeys(
    { ...source, connection: scope.connection },
    signal,
    true,
  );
  if (
    fresh.actor !== report.actor ||
    !sameKey(previous, find(fresh, previous.id))
  )
    throw changed();
}

async function verifyTarget(
  scope: KeyScope,
  report: KeyReport,
  change: KeyChange,
  signal: AbortSignal,
) {
  const fresh = await readKeys(scope, signal);
  if (report.actor !== fresh.actor || report.scope !== fresh.scope)
    throw changed();
  // A POST may attach an existing key, so there is no target ID to check
  // beforehand. Confirm new write access against the reviewed branch rules.
  if (
    change.kind === 'add' &&
    change.write &&
    JSON.stringify(report.branches) !== JSON.stringify(fresh.branches)
  )
    throw changed();
  if ('id' in change) {
    const before = find(report, change.id);
    if (
      !sameKey(before, find(fresh, change.id)) ||
      JSON.stringify(
        report.branches?.[change.id] ?? (report.branches ? [] : null),
      ) !==
        JSON.stringify(
          fresh.branches?.[change.id] ?? (fresh.branches ? [] : null),
        )
    )
      throw changed();
    // GitLab compares If-Unmodified-Since with the association's updated_at,
    // which is not returned by the project deploy key endpoint.
    const detail = await getKey(scope, change.id, signal);
    if (!sameKey(before, detail.key)) throw changed();
    return { fresh, date: detail.date };
  }
  return { fresh, date: undefined };
}
async function send(
  { connection }: KeyScope,
  request: Request,
  signal: AbortSignal,
  date?: string,
) {
  const { method, path, body } = request;
  const response = await fetch(
    resolveGitlabRequestUrl(connection.gitlabUrl, `/api/v4${path}`),
    {
      method,
      signal,
      cache: 'no-store',
      redirect: 'error',
      headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
        'PRIVATE-TOKEN': connection.gitToken,
        ...(body && { 'Content-Type': 'application/json' }),
        ...(method === 'DELETE' && date && { 'If-Unmodified-Since': date }),
      }),
      ...(body && { body: JSON.stringify(body) }),
    },
  ).catch(() => {
    throw uncertain();
  });
  if ([401, 403].includes(response.status)) throw denied();
  if ([404, 409, 412].includes(response.status)) throw changed();
  if ([400, 422].includes(response.status))
    throw new LocalizedError('deployKeys.rejected');
  if (response.status === 429) throw new LocalizedError('deployKeys.limited');
  if (!response.ok) throw uncertain();
  return response;
}
async function verifyResponse(response: Response, change: KeyChange) {
  if (change.kind === 'remove') {
    if (response.status !== 204) throw uncertain();
    return change.id;
  }
  if (![200, 201].includes(response.status)) throw uncertain();
  const payload = await response.json();
  // The enable endpoint returns a DeployKey without can_push. Read its
  // project-specific permissions back separately.
  if (change.kind === 'enable') {
    if (payload?.id !== change.previous.id) throw uncertain();
    return change.previous.id;
  }
  const key = await parseKey(payload);
  if (
    change.kind === 'edit'
      ? key.id !== change.id
      : key.fingerprint !== change.fingerprint
  )
    throw uncertain();
  return key.id;
}

function verifyOutcome(
  report: KeyReport,
  after: KeyReport,
  change: KeyChange,
  id: number,
) {
  if (report.actor !== after.actor || report.scope !== after.scope)
    throw uncertain();
  const saved = after.keys.find((key) => key.id === id);
  if (change.kind === 'remove') {
    if (saved) throw uncertain();
    return true;
  }
  const fingerprint =
    change.kind === 'add'
      ? change.fingerprint
      : change.kind === 'enable'
        ? change.previous.fingerprint
        : find(report, change.id).fingerprint;
  if (!saved || saved.fingerprint !== fingerprint) throw uncertain();
  if (change.kind === 'enable')
    return sameKey({ ...change.previous, write: false }, saved);
  const expires =
    change.kind === 'add' ? change.expires : find(report, change.id).expires;
  // GitLab may link an existing key and keep its original title and expiry.
  // For a shared key it may also accept can_push but ignore a title change.
  return (
    saved.write === change.write &&
    saved.title === change.title &&
    saved.expires === expires
  );
}

export async function saveKey(
  scope: KeyScope,
  report: KeyReport,
  change: KeyChange,
  confirmation: string,
  signal: AbortSignal,
  isCurrent: () => boolean,
) {
  signal.throwIfAborted();
  const target = { ...scope, connection: { ...scope.connection } };
  const original = JSON.stringify([change, report]);
  const current = () =>
    isCurrent() &&
    scope.connection.gitToken === target.connection.gitToken &&
    report.scope === keyFor(target) &&
    keyFor(scope) === report.scope &&
    original === JSON.stringify([change, report]);
  if (!current()) throw changed();
  const request = await prepare(target, report, change, confirmation);
  await verifySource(target, report, change, signal);
  const { fresh, date } = await verifyTarget(target, report, change, signal);
  const checked = await prepare(target, fresh, change, confirmation);
  signal.throwIfAborted();
  if (!current() || JSON.stringify(checked) !== JSON.stringify(request))
    throw changed();
  const result = await send(target, request, signal, date);
  try {
    const id = await verifyResponse(result, change);
    if (!current()) throw uncertain();
    const after = await readKeys(target, signal);
    if (!current()) throw uncertain();
    return {
      report: after,
      id,
      matched: verifyOutcome(report, after, change, id),
    };
  } catch {
    // A lost response never triggers a second write.
    throw uncertain();
  }
}
