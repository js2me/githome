import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  buildGitlabRequestHeaders,
  resolveGitlabRequestUrl,
} from '../../../client';
import { readPushRules } from './read';
import {
  changed,
  checkChange,
  denied,
  effective,
  fields,
  keyFor,
  type PushChange,
  type PushReport,
  type PushScope,
  parseRule,
  pathFor,
  uncertain,
} from './rules';

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

function verifyStatus(status: number, change: PushChange) {
  if ([401, 403].includes(status)) throw denied();
  if ([404, 409, 412].includes(status)) throw changed();
  if (status === 429) throw new LocalizedError('pushRules.limited');
  if ([400, 405, 422].includes(status))
    throw new LocalizedError('pushRules.invalid');
  const expected =
    change.type === 'delete' ? 204 : change.type === 'create' ? 201 : 200;
  if (status !== expected) throw uncertain();
}

async function verifySaved(
  scope: PushScope,
  previous: PushReport,
  change: PushChange,
  response: Response,
  signal: AbortSignal,
) {
  const saved =
    change.type === 'delete'
      ? undefined
      : parseRule(scope, await response.json());
  const { report } = await readPushRules(scope, signal);
  if (!same(report.access, previous.access) || !same(report.rule, saved))
    throw uncertain();
  if (change.type === 'delete') return report;
  if (!saved || saved.unknown) throw uncertain();
  const original = previous.rule;
  if (
    original &&
    (original.id !== saved.id || original.createdAt !== saved.createdAt)
  )
    throw uncertain();
  for (const key of fields) {
    // GitLab can store disabled checks as null. A missing key is never proof
    // that a submitted change took effect.
    if (Object.hasOwn(change.patch, key)) {
      if (
        !Object.hasOwn(saved.values, key) ||
        effective(key, saved.values[key]) !== change.patch[key]
      )
        throw uncertain();
    } else if (original && original.values[key] !== saved.values[key])
      throw uncertain();
  }
  return report;
}

export async function savePushRules(
  scope: PushScope,
  report: PushReport,
  change: PushChange,
  signal: AbortSignal,
  isCurrent: () => boolean = () => true,
) {
  signal.throwIfAborted();
  if (!isCurrent()) throw changed();
  const target = { ...scope, connection: { ...scope.connection } };
  checkChange(target, report, change);
  const snapshot = JSON.stringify([report, change]);
  const current = () =>
    isCurrent() &&
    keyFor(target) === keyFor(scope) &&
    scope.connection.gitToken === target.connection.gitToken &&
    snapshot === JSON.stringify([report, change]);
  const { report: fresh, date } = await readPushRules(target, signal);
  signal.throwIfAborted();
  if (!current() || !same(fresh, report)) throw changed();
  checkChange(target, fresh, change);
  const body =
    change.type === 'delete' ? undefined : JSON.stringify({ ...change.patch });
  const { connection } = target;
  // Only the group endpoint implements destroy_conditionally!.
  const conditional =
    change.type === 'delete' && target.kind === 'groups' && date;
  try {
    const response = await fetch(
      resolveGitlabRequestUrl(
        connection.gitlabUrl,
        `/api/v4${pathFor(target)}`,
      ),
      {
        method:
          change.type === 'create'
            ? 'POST'
            : change.type === 'edit'
              ? 'PUT'
              : 'DELETE',
        signal,
        redirect: 'error',
        headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
          'PRIVATE-TOKEN': connection.gitToken,
          ...(body && { 'Content-Type': 'application/json' }),
          ...(conditional && { 'If-Unmodified-Since': conditional }),
        }),
        body,
      },
    );
    verifyStatus(response.status, change);
    const result = await verifySaved(
      target,
      fresh,
      change,
      response,
      signal,
    ).catch(() => {
      throw uncertain();
    });
    if (!current()) throw uncertain();
    return result;
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof LocalizedError && error.key.startsWith('pushRules.'))
      throw error;
    throw uncertain();
  }
}
