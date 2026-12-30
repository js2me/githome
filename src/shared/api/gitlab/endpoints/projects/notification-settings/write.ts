import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  buildGitlabRequestHeaders,
  resolveGitlabRequestUrl,
} from '../../../client';
import {
  changed,
  denied,
  type EmailChange,
  type EmailReport,
  type EmailScope,
  keyFor,
  limited,
  parsePreferences,
  prepare,
  scopedPath,
  uncertain,
} from './contracts';
import { readEmailSettings } from './read';

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

function checkStatus(status: number) {
  if (status === 429) throw limited();
  if ([401, 403, 404].includes(status)) throw denied();
  if ([409, 412].includes(status)) throw changed();
  if ([400, 405, 422].includes(status))
    throw new LocalizedError('gitlabEmail.rejected');
  if (status !== 200) throw uncertain();
}

async function verify(
  scope: EmailScope,
  report: EmailReport,
  change: EmailChange,
  response: Response,
  signal: AbortSignal,
) {
  const accepted = parsePreferences(scope.kind, await response.json());
  const saved = await readEmailSettings(scope, signal);
  if (!same(report.access, saved.access) || !same(accepted, saved.preferences))
    throw uncertain();
  if ('level' in change) {
    if (saved.preferences.level !== change.level) throw uncertain();
  } else {
    const events = { ...report.preferences.events, ...change.events };
    if (!same({ ...report.preferences, events }, saved.preferences))
      throw uncertain();
  }
  return saved;
}

export async function saveEmailSettings(
  scope: EmailScope,
  report: EmailReport,
  change: EmailChange,
  signal: AbortSignal,
  isCurrent: () => boolean = () => true,
) {
  signal.throwIfAborted();
  if (!isCurrent()) throw changed();
  const target = { ...scope, connection: { ...scope.connection } };
  const snapshot = JSON.stringify([report, change]);
  const { connection } = target;
  const current = () =>
    isCurrent() &&
    keyFor(scope) === keyFor(target) &&
    scope.connection.gitToken === connection.gitToken &&
    snapshot === JSON.stringify([report, change]);
  const patch = prepare(target, report, change);
  const fresh = await readEmailSettings(target, signal);
  signal.throwIfAborted();
  if (
    !current() ||
    !same(fresh, report) ||
    !same(patch, prepare(target, fresh, change))
  )
    throw changed();
  try {
    const response = await fetch(
      resolveGitlabRequestUrl(connection.gitlabUrl, scopedPath(target)),
      {
        method: 'PUT',
        redirect: 'error',
        signal,
        headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
          'PRIVATE-TOKEN': connection.gitToken,
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify(patch),
      },
    );
    checkStatus(response.status);
    const saved = await verify(target, fresh, change, response, signal).catch(
      () => {
        throw uncertain();
      },
    );
    if (!current()) throw uncertain();
    return saved;
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof LocalizedError && error.key.startsWith('gitlabEmail.'))
      throw error;
    throw uncertain();
  }
}
