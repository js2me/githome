import {
  buildGitlabRequestHeaders,
  resolveGitlabRequestUrl,
} from '../../../client';
import {
  changed,
  confirmation,
  type Delivery,
  denied,
  identity,
  invalid,
  pathOf,
  positive,
  same,
  uncertain,
  type Webhook,
  WebhookError,
  type WebhookReport,
  type WebhookScope,
} from './contracts';
import {
  type HookFields,
  type HookPatch,
  type Proposal,
  planHook,
  verifyHook,
} from './edit/plan';
import { type Collection, validKey, type WebhookSecrets } from './edit/secrets';
import {
  canTest,
  type HistoryFilter,
  type HookEvent,
  hookEvents,
  validCode,
} from './events';
import { parseHook } from './parse';
import { listHooks, readDeliveries, readHook } from './read';

export type HookChange = (
  | {
      kind: 'save';
      hook?: Webhook;
      fields: HookFields;
      review: Proposal;
      input: WebhookSecrets;
    }
  | { kind: 'delete'; hook: Webhook }
  | { kind: 'test'; hook: Webhook; event: HookEvent }
  | {
      kind: 'resend';
      hook: Webhook;
      delivery: Delivery;
      page: number;
      filter: HistoryFilter;
    }
  | { kind: 'removeKey'; hook: Webhook; collection: Collection; key: string }
) & { confirmed: boolean; confirmation: string };

interface Request {
  method: 'POST' | 'PUT' | 'DELETE';
  path: string;
  patch?: HookPatch;
  date?: string;
}
export interface Outcome {
  report: WebhookReport;
  responseStatus?: number;
}

function assertChange(
  scope: WebhookScope,
  report: WebhookReport,
  change: HookChange,
) {
  if (change.confirmed !== true || identity(scope) !== report.access.key)
    throw changed();
  const { hook } = change;
  if (!hook) {
    if (change.kind !== 'save' || change.review.hookId !== undefined)
      throw changed();
    return;
  }
  if (
    !positive(hook.id) ||
    !report.hooks.some(
      (item) =>
        item.id === hook.id &&
        item.destination === hook.destination &&
        item.createdAt === hook.createdAt,
    )
  )
    throw changed();
  if (
    (change.kind === 'delete' ||
      change.kind === 'removeKey' ||
      (change.kind === 'save' && change.fields.replace)) &&
    change.confirmation !== confirmation(scope, hook)
  )
    throw changed();
  if (
    change.kind === 'test' &&
    (!canTest(change.event) ||
      !hookEvents(scope.kind).includes(change.event) ||
      hook.events[change.event] !== true)
  )
    throw invalid();
  if (
    change.kind === 'resend' &&
    (!positive(change.delivery?.id) || !change.delivery.event)
  )
    throw invalid();
  if (change.kind === 'removeKey') {
    const keys =
      change.collection === 'custom_headers'
        ? hook.headers
        : change.collection === 'url_variables'
          ? hook.variables
          : undefined;
    if (!validKey(change.key) || !keys?.includes(change.key)) throw changed();
  }
}

async function prepare(
  scope: WebhookScope,
  report: WebhookReport,
  change: HookChange,
  signal: AbortSignal,
): Promise<Request> {
  const current = await listHooks(scope, signal, report.access);
  const { hook } = change;
  const path = pathOf(scope, hook?.id);
  let date: string | undefined;
  if (hook) {
    const fresh = await readHook(scope, hook.id, signal);
    if (!same(fresh.hook, hook)) throw changed();
    date = fresh.date;
  }
  switch (change.kind) {
    case 'save': {
      const { review, patch } = await planHook(
        scope,
        current,
        hook,
        change.fields,
        change.input,
      );
      if (!same(review, change.review)) throw changed();
      return { method: hook ? 'PUT' : 'POST', path, patch };
    }
    case 'delete':
      return { method: 'DELETE', path, date };
    case 'test':
      return { method: 'POST', path: `${path}/test/${change.event}` };
    case 'resend': {
      const { items } = await readDeliveries(
        scope,
        change.hook.id,
        change.page,
        change.filter,
        signal,
      );
      if (!items.some((item) => same(item, change.delivery))) throw changed();
      return {
        method: 'POST',
        path: `${path}/events/${change.delivery.id}/resend`,
      };
    }
    case 'removeKey':
      return {
        method: 'DELETE',
        path: `${path}/${change.collection}/${encodeURIComponent(change.key)}`,
      };
    default:
      throw invalid();
  }
}

async function send(
  scope: WebhookScope,
  request: Request,
  signal: AbortSignal,
) {
  const { connection } = scope;
  const { path, method, patch, date } = request;
  const headers = buildGitlabRequestHeaders(connection.gitlabUrl, {
    'PRIVATE-TOKEN': connection.gitToken,
    ...(patch && { 'Content-Type': 'application/json' }),
    ...(date && { 'If-Unmodified-Since': date }),
  });
  const response = await fetch(
    resolveGitlabRequestUrl(connection.gitlabUrl, `/api/v4${path}`),
    {
      headers,
      method,
      signal,
      cache: 'no-store',
      redirect: 'error',
      body: patch ? JSON.stringify(patch) : undefined,
    },
  );
  // Never return raw validation errors. GitLab may include the posted values.
  const { status } = response;
  if (status === 401 || status === 403) throw denied();
  if ([404, 409, 412].includes(status)) throw changed();
  if ([400, 405, 422].includes(status)) throw new WebhookError('rejected');
  if (status === 429) throw new WebhookError('limited');
  if (status !== (method === 'POST' ? 201 : method === 'PUT' ? 200 : 204))
    throw uncertain();
  return response;
}

async function verify(
  scope: WebhookScope,
  original: WebhookReport,
  change: HookChange,
  request: Request,
  response: Response,
  signal: AbortSignal,
): Promise<Outcome> {
  if (change.kind === 'test') return { report: original };
  if (change.kind === 'resend') {
    const status = String((await response.json())?.response_status);
    if (!validCode(status)) throw uncertain();
    return { report: original, responseStatus: Number(status) };
  }
  const report = await listHooks(scope, signal, original.access);
  if (change.kind === 'delete') {
    if (report.hooks.some((item) => item.id === change.hook.id))
      throw uncertain();
  } else if (change.kind === 'removeKey') {
    const { hook } = await readHook(scope, change.hook.id, signal);
    const field =
      change.collection === 'custom_headers' ? 'headers' : 'variables';
    const expected = {
      ...change.hook,
      [field]: change.hook[field]?.filter((key) => key !== change.key),
    };
    if (!same(expected, hook)) throw uncertain();
  } else {
    const saved = await parseHook(scope, await response.json());
    if (
      !request.patch ||
      !report.hooks.some(
        (item) =>
          item.id === saved.id && item.destination === saved.destination,
      )
    )
      throw uncertain();
    if (!change.hook && original.hooks.some((item) => item.id === saved.id))
      throw uncertain();
    const { hook } = await readHook(scope, saved.id, signal);
    if (!same(saved, hook)) throw uncertain();
    await verifyHook(hook, request.patch, change.hook);
  }
  return { report };
}

export async function saveHook(
  scope: WebhookScope,
  report: WebhookReport,
  change: HookChange,
  signal: AbortSignal,
  isCurrent: () => boolean,
) {
  signal.throwIfAborted();
  const target = { ...scope, connection: { ...scope.connection } };
  const snapshot = JSON.stringify([report, change]);
  const current = () =>
    isCurrent() &&
    identity(target) === identity(scope) &&
    scope.connection.gitToken === target.connection.gitToken &&
    snapshot === JSON.stringify([report, change]);
  if (!current()) throw changed();
  assertChange(target, report, change);
  const request = await prepare(target, report, change, signal);
  signal.throwIfAborted();
  if (!current()) throw changed();
  assertChange(target, report, change);
  try {
    const response = await send(target, request, signal);
    return await verify(
      target,
      report,
      change,
      request,
      response,
      signal,
    ).catch(() => {
      throw uncertain();
    });
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof WebhookError) throw error;
    throw uncertain();
  }
}
