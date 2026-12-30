import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  buildGitlabRequestHeaders,
  resolveGitlabRequestUrl,
} from '../../../client';
import {
  type Ancestor,
  changed,
  denied,
  type EmailAccess,
  type EmailReport,
  type EmailScope,
  type Inheritance,
  invalid,
  keyFor,
  limited,
  parsePreferences,
  scopedPath,
  validId,
} from './contracts';

interface Parent {
  id?: string;
  fullPath?: string;
  emailsEnabled?: boolean;
  parent?: Parent | null;
}
interface Context {
  currentUser?: { id?: string };
  subject?: Parent & { markedForDeletion?: boolean };
}

const chunk = 7;
function contextQuery(scope: EmailScope, withParents: boolean) {
  const group = scope.kind === 'groups';
  const depth =
    withParents && !scope.personal
      ? Math.min(chunk, scope.fullPath.split('/').length - 1)
      : 0;
  let parents = '';
  for (let i = depth - 1; i >= 0; i--) {
    const label = i === 0 && !group ? 'parent:group' : 'parent';
    parents = `${label} { id fullPath emailsEnabled ${parents} }`;
  }
  return `query GitLabEmailContext($path: ID!) {
    currentUser { id }
    subject: ${group ? 'group' : 'project'}(fullPath:$path) {
      id fullPath markedForDeletion ${group ? 'emailsEnabled' : ''}
      ${parents}
    }
  }`;
}

async function context(
  scope: EmailScope,
  signal: AbortSignal,
  parents = true,
): Promise<Context> {
  const { connection } = scope;
  signal.throwIfAborted();
  const response = await fetch(
    resolveGitlabRequestUrl(connection.gitlabUrl, '/api/graphql'),
    {
      method: 'POST',
      cache: 'no-store',
      redirect: 'error',
      signal,
      headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
        'PRIVATE-TOKEN': connection.gitToken,
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify({
        query: contextQuery(scope, parents),
        variables: { path: scope.fullPath },
      }),
    },
  );
  if (response.status === 429) throw limited();
  if ([401, 403, 404].includes(response.status)) throw denied();
  if (response.status >= 500) throw invalid();
  const payload = await response.json();
  // A project token may not be able to inspect its containing groups.
  // Keep personal settings accessible without assuming who supplies defaults.
  if (parents && payload?.errors?.length) return context(scope, signal, false);
  if (response.status !== 200 || payload?.errors?.length || !payload?.data)
    throw denied();
  return payload.data as Context;
}
async function access(
  scope: EmailScope,
  signal: AbortSignal,
): Promise<EmailAccess> {
  const key = keyFor(scope);
  const { currentUser, subject } = await context(scope, signal);
  const actor = currentUser?.id;
  if (
    typeof actor !== 'string' ||
    !/^gid:\/\/gitlab\/User\/[1-9]\d*$/.test(actor) ||
    !subject
  )
    throw denied();
  if (
    subject.id !==
      `gid://gitlab/${scope.kind === 'groups' ? 'Group' : 'Project'}/${scope.id}` ||
    subject.fullPath !== scope.fullPath ||
    subject.markedForDeletion !== false
  )
    throw changed();

  const parents: Ancestor[] = [];
  let muted = scope.muted === true || subject.emailsEnabled === false;
  let path = scope.fullPath;
  let next = subject.parent;
  while (next && parents.length < chunk) {
    const slash = path.lastIndexOf('/');
    const match =
      typeof next.id === 'string' &&
      /^gid:\/\/gitlab\/Group\/([1-9]\d*)$/.exec(next.id);
    const id = match ? Number(match[1]) : 0;
    if (
      !validId(id) ||
      slash < 1 ||
      next.fullPath !== path.slice(0, slash) ||
      parents.some((item) => item.id === id)
    )
      break;
    path = next.fullPath;
    parents.push({ id, fullPath: path });
    muted ||= next.emailsEnabled === false;
    next = next.parent;
  }
  return {
    actor,
    key,
    parents,
    muted,
    complete: !!scope.personal || !path.includes('/'),
  };
}

async function readPreferences(scope: EmailScope, signal: AbortSignal) {
  const { connection } = scope;
  signal.throwIfAborted();
  const response = await fetch(
    resolveGitlabRequestUrl(connection.gitlabUrl, scopedPath(scope)),
    {
      cache: 'no-store',
      redirect: 'error',
      signal,
      headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
        'PRIVATE-TOKEN': connection.gitToken,
      }),
    },
  );
  if (response.status === 429) throw limited();
  if ([401, 403, 404].includes(response.status)) throw denied();
  if (response.status !== 200) throw invalid();
  return parsePreferences(scope.kind, await response.json());
}

export async function readEmailSettings(
  scope: EmailScope,
  signal: AbortSignal,
): Promise<EmailReport> {
  try {
    const identity = await access(scope, signal);
    const preferences = await readPreferences(scope, signal);
    signal.throwIfAborted();
    return { access: identity, preferences };
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof LocalizedError && error.key.startsWith('gitlabEmail.'))
      throw error;
    throw new LocalizedError('gitlabEmail.failed');
  }
}

export async function resolveInheritance(
  scope: EmailScope,
  report: EmailReport,
  signal: AbortSignal,
): Promise<Inheritance> {
  // A scoped global setting walks up to the first explicit group level.
  // Never call the account endpoint, which would also expose its email address.
  let identity = report.access;
  if (identity.key !== keyFor(scope)) throw changed();
  try {
    for (;;) {
      signal.throwIfAborted();
      const { parents, complete } = identity;
      for (const parent of parents) {
        const source = {
          ...parent,
          kind: 'groups',
          connection: scope.connection,
        } as const;
        const { level } = await readPreferences(source, signal);
        if (level !== 'global')
          return { kind: 'group', path: parent.fullPath, level };
      }
      if (complete) return { kind: 'account' };
      const last = parents.at(-1);
      if (!last || parents.length !== chunk) return { kind: 'unknown' };
      identity = await access(
        { ...last, kind: 'groups', connection: scope.connection },
        signal,
      );
      if (identity.actor !== report.access.actor) return { kind: 'unknown' };
    }
  } catch {
    signal.throwIfAborted();
    return { kind: 'unknown' };
  }
}
