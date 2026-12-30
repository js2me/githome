import {
  buildGitlabPath,
  GitLabGraphqlError,
  gitlabFetch,
  gitlabGraphql,
} from '../../../client';
import {
  changed,
  type DeliveryPage,
  denied,
  identity,
  invalid,
  pathOf,
  positive,
  same,
  type Webhook,
  type WebhookAccess,
  WebhookError,
  type WebhookReport,
  type WebhookScope,
} from './contracts';
import { type HistoryFilter, validFilter } from './events';
import { parseDelivery, parseHook } from './parse';

interface Permissions {
  currentUser?: { id?: string };
  subject?: {
    id?: string;
    fullPath?: string;
    markedForDeletion?: boolean;
    archived?: boolean;
    maxAccessLevel?: { integerValue?: number };
    userPermissions?: { edit?: boolean; administrator?: boolean };
  };
}
function safeError(error: unknown) {
  if (error instanceof WebhookError) return error;
  if (error instanceof GitLabGraphqlError) return denied();
  const status =
    error && typeof error === 'object' && 'status' in error
      ? Number(error.status)
      : 0;
  if (status === 429) return new WebhookError('limited');
  if ([401, 403, 404].includes(status)) return denied();
  return new WebhookError('failed');
}
async function accessOf(scope: WebhookScope, signal: AbortSignal) {
  const key = identity(scope);
  const group = scope.kind === 'groups';
  const query = `query WebhookAccess($path: ID!) {
    currentUser { id }
    subject: ${group ? 'group' : 'project'}(fullPath: $path) {
      id fullPath archived markedForDeletion
      maxAccessLevel { integerValue }
      userPermissions { edit: ${group ? 'changeGroup' : 'adminProject'} administrator: adminAllResources }
    }
  }`;
  const data = await gitlabGraphql<Permissions>(
    scope.connection,
    query,
    { path: scope.fullPath },
    signal,
  );
  const actor = data?.currentUser?.id;
  const subject = data?.subject;
  if (!actor || !/^gid:\/\/gitlab\/User\/[1-9]\d*$/.test(actor) || !subject)
    throw denied();
  if (
    subject.id !== `gid://gitlab/${group ? 'Group' : 'Project'}/${scope.id}` ||
    subject.fullPath !== scope.fullPath
  )
    throw changed();
  if (subject.markedForDeletion !== false || subject.archived !== false)
    throw denied();
  const level = subject.maxAccessLevel?.integerValue;
  const admin = subject.userPermissions?.administrator === true;
  const edit = subject.userPermissions?.edit === true;
  const eligible = level === 50 || (!group && level === 40);
  // A REST read is also required. Group hooks are Premium/Ultimate and tokens
  // can authorize only a subset of operations for an otherwise eligible user.
  if (!admin && !eligible && !edit) throw denied();
  return { key, actor, level, admin, edit };
}

export async function checkAccess(
  scope: WebhookScope,
  signal: AbortSignal,
  previous?: WebhookAccess,
) {
  signal.throwIfAborted();
  try {
    const access = await accessOf(scope, signal);
    if (previous && !same(access, previous)) throw changed();
    return access;
  } catch (error) {
    signal.throwIfAborted();
    throw safeError(error);
  }
}

async function read(
  scope: WebhookScope,
  path: string,
  signal: AbortSignal,
  detail = false,
) {
  signal.throwIfAborted();
  try {
    const response = await gitlabFetch(scope.connection, path, signal, {
      cache: 'no-store',
      redirect: 'error',
    });
    if (response.status !== 200) throw invalid();
    return {
      value: (await response.json()) as unknown,
      headers: response.headers,
    };
  } catch (error) {
    signal.throwIfAborted();
    if (
      detail &&
      error &&
      typeof error === 'object' &&
      'status' in error &&
      error.status === 404
    )
      throw changed();
    throw safeError(error);
  }
}

function nextPage(headers: Headers, page: number, count: number, size: number) {
  const raw = headers.get('x-next-page')?.trim();
  if (raw) {
    if (!/^\d+$/.test(raw) || Number(raw) !== page + 1) throw invalid();
    return page + 1;
  }
  if (raw === '') return;
  const link = headers.get('link');
  if (link) return /rel="?next"?/.test(link) ? page + 1 : undefined;
  const total = headers.get('x-total-pages');
  if (total) return Number(total) > page ? page + 1 : undefined;
  if (count === size) return page + 1;
}

export async function listHooks(
  scope: WebhookScope,
  signal: AbortSignal,
  previous?: WebhookAccess,
): Promise<WebhookReport> {
  const access = await checkAccess(scope, signal, previous);
  const hooks: Webhook[] = [];
  const seen = new Set<number>();
  const per_page = 100;
  let page: number | undefined = 1;
  while (page !== undefined) {
    const { value, headers } = await read(
      scope,
      buildGitlabPath(pathOf(scope), { page, per_page }),
      signal,
    );
    if (!Array.isArray(value) || value.length > per_page) throw invalid();
    for (const raw of value) {
      const hook = await parseHook(scope, raw);
      if (seen.has(hook.id)) throw changed();
      seen.add(hook.id);
      hooks.push(hook);
    }
    page = nextPage(headers, page, value.length, per_page);
    if (page && (!value.length || page > 100)) throw invalid();
  }
  return { access, hooks };
}

export async function readHook(
  scope: WebhookScope,
  id: number,
  signal: AbortSignal,
) {
  if (!positive(id)) throw changed();
  const { value, headers } = await read(scope, pathOf(scope, id), signal, true);
  const hook = await parseHook(scope, value);
  if (hook.id !== id) throw changed();
  const date = headers.get('date');
  return {
    hook,
    date:
      date && Number.isFinite(Date.parse(date))
        ? new Date(date).toUTCString()
        : undefined,
  };
}
export async function readDeliveries(
  scope: WebhookScope,
  id: number,
  page: number,
  status: HistoryFilter,
  signal: AbortSignal,
): Promise<DeliveryPage> {
  if (!positive(id) || !positive(page) || !validFilter(status)) throw invalid();
  const per_page = 20;
  const path = buildGitlabPath(`${pathOf(scope, id)}/events`, {
    page,
    per_page,
    status: status || undefined,
  });
  const { value, headers } = await read(scope, path, signal);
  if (!Array.isArray(value) || value.length > per_page) throw invalid();
  const items = value.map(parseDelivery);
  if (new Set(items.map((item) => item.id)).size !== items.length)
    throw changed();
  return { page, items, next: nextPage(headers, page, items.length, per_page) };
}
