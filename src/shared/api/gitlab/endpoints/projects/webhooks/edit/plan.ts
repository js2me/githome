import {
  changed,
  invalid,
  type Logging,
  logging,
  type Strategy,
  same,
  strategies,
  type Webhook,
  WebhookError,
  type WebhookReport,
  type WebhookScope,
} from '../contracts';
import { allEvents, type HookEvent, hookEvents } from '../events';
import { revision } from '../parse';
import {
  newEndpoint,
  type Pair,
  validateSecrets,
  type WebhookSecrets,
} from './secrets';

export interface HookFields {
  name: string;
  description: string;
  strategy: Strategy;
  pattern: string;
  events: Partial<Record<HookEvent, boolean>>;
  logs: Partial<Record<Logging, boolean>>;
  verifyTls: boolean;
  replace: boolean;
  clearTemplate: boolean;
}
export type HookPatch = Partial<Record<HookEvent | Logging, boolean>> & {
  url?: string;
  name?: string;
  description?: string;
  token?: string;
  signing_token?: string;
  branch_filter_strategy?: Strategy;
  push_events_branch_filter?: string;
  enable_ssl_verification?: boolean;
  custom_webhook_template?: string;
  custom_headers?: Pair[];
  url_variables?: Pair[];
};

export interface Proposal {
  hookId?: number;
  origin: string;
  keys: (keyof HookPatch)[];
  headers: string[];
  variables: string[];
  proof: string;
}

export function initialFields(hook?: Webhook): HookFields {
  return {
    name: hook?.name ?? '',
    description: hook?.description ?? '',
    strategy: hook?.strategy ?? 'all_branches',
    pattern: hook?.pattern ?? '',
    events: hook ? { ...hook.events } : { push_events: true },
    logs: hook
      ? { ...hook.logging }
      : { log_successful_deliveries: false, log_failed_deliveries: true },
    verifyTls: hook?.verifyTls ?? true,
    replace: !hook,
    clearTemplate: false,
  };
}

function eventPatch(scope: WebhookScope, fields: HookFields, hook?: Webhook) {
  const patch: HookPatch = {};
  const events = hookEvents(scope.kind);
  if (
    Object.keys(fields.events).some((key) => !events.includes(key as HookEvent))
  )
    throw invalid();
  if (!events.some((key) => fields.events[key] === true))
    throw new WebhookError('missingEvents');
  for (const key of events) {
    const desired = fields.events[key];
    if (desired === hook?.events[key]) continue;
    if (
      typeof desired !== 'boolean' ||
      (hook && hook.events[key] === undefined)
    )
      throw invalid();
    // GitLab enables push events by default. Explicitly disable them when only other events were chosen.
    if (hook || desired || key === 'push_events') patch[key] = desired;
  }
  if (!hook && patch.push_events === undefined) patch.push_events = false;
  for (const key of logging) {
    const desired = fields.logs[key];
    if (desired === hook?.logging[key]) continue;
    if (
      typeof desired !== 'boolean' ||
      (hook && hook.logging[key] === undefined)
    )
      throw invalid();
    if (hook || desired !== (key === 'log_failed_deliveries'))
      patch[key] = desired;
  }
  addBranchFilter(patch, fields, hook);
  return patch;
}

function addBranchFilter(patch: HookPatch, fields: HookFields, hook?: Webhook) {
  if (fields.events.push_events) {
    const pattern =
      fields.strategy === 'all_branches' ? '' : fields.pattern.trim();
    if (
      hook &&
      hook.strategy === fields.strategy &&
      hook.pattern === fields.pattern
    )
      return;
    if (
      !strategies.includes(fields.strategy) ||
      (!pattern && fields.strategy !== 'all_branches') ||
      /[\r\n\0]/.test(pattern)
    )
      throw new WebhookError('badPattern');
    if (fields.strategy !== hook?.strategy || pattern !== hook?.pattern) {
      patch.branch_filter_strategy = fields.strategy;
      if (pattern) patch.push_events_branch_filter = pattern;
    }
  }
}

export async function planHook(
  scope: WebhookScope,
  report: WebhookReport,
  hook: Webhook | undefined,
  fields: HookFields,
  input: WebhookSecrets,
) {
  if (
    hook &&
    !report.hooks.some(
      (item) =>
        item.id === hook.id &&
        item.destination === hook.destination &&
        item.createdAt === hook.createdAt,
    )
  )
    throw changed();
  if (!hook && !fields.replace) throw invalid();
  if (fields.replace !== !!input.url) throw new WebhookError('badUrl');
  const patch = eventPatch(scope, fields, hook);
  const name = fields.name;
  const description = fields.description;
  if (name.length > 255 || description.length > 2048 || /[\r\n\0]/.test(name))
    throw invalid();
  if (name !== (hook?.name ?? '')) patch.name = name;
  if (description !== (hook?.description ?? ''))
    patch.description = description;
  if (fields.verifyTls !== hook?.verifyTls) {
    if (fields.verifyTls !== true) throw invalid();
    patch.enable_ssl_verification = true;
  }
  validateSecrets(input, hook);
  const origin = await addEndpoint(patch, fields, report, hook, input);
  addCredentials(patch, fields, hook, input);
  const keys = Object.keys(patch) as (keyof HookPatch)[];
  if (!keys.length) throw new WebhookError('noChanges');
  const review: Proposal = {
    hookId: hook?.id,
    origin,
    keys,
    headers: input.headers.map((pair) => pair.key),
    variables: input.variables.map((pair) => pair.key),
    proof: await revision(JSON.stringify([report.access, hook, patch])),
  };
  return { review, patch };
}

async function addEndpoint(
  patch: HookPatch,
  fields: HookFields,
  report: WebhookReport,
  hook: Webhook | undefined,
  input: WebhookSecrets,
) {
  const origin = fields.replace
    ? newEndpoint(input.url, input.variables)
    : hook?.origin;
  if (!origin) throw new WebhookError('badUrl');
  if (fields.replace) {
    const destination = await revision(input.url);
    if (report.hooks.some((item) => item.destination === destination))
      throw new WebhookError('duplicate');
    // GitLab clears all old headers and variables on an interpolated URL change.
    // Never silently let it drop new values or forward an old token elsewhere.
    if (
      hook &&
      (input.headers.length ||
        (hook.variables?.length && input.variables.length))
    )
      throw new WebhookError('badKeys');
    if (
      (hook?.token && !input.token) ||
      (hook?.signingToken && !input.signingToken)
    )
      throw new WebhookError('badSecret');
    patch.url = input.url;
  } else if (input.variables.length) {
    if (
      !hook?.variables ||
      input.variables.some((pair) => hook.variables?.includes(pair.key))
    )
      throw new WebhookError('badKeys');
  }
  if (
    (!origin.startsWith('https://') || !fields.verifyTls) &&
    (input.token ||
      input.signingToken ||
      input.headers.length ||
      input.variables.length)
  )
    throw new WebhookError('unsafeTarget');
  return origin;
}

function addCredentials(
  patch: HookPatch,
  fields: HookFields,
  hook: Webhook | undefined,
  input: WebhookSecrets,
) {
  if (input.token) patch.token = input.token;
  if (input.signingToken) patch.signing_token = input.signingToken;
  if (input.headers.length)
    patch.custom_headers = input.headers.map((pair) => ({ ...pair }));
  if (input.variables.length)
    patch.url_variables = input.variables.map((pair) => ({ ...pair }));
  if (fields.clearTemplate) {
    if (!hook?.template || input.template) throw invalid();
    patch.custom_webhook_template = '';
  } else if (input.template) patch.custom_webhook_template = input.template;
}

export async function verifyHook(
  saved: Webhook,
  patch: HookPatch,
  hook?: Webhook,
) {
  if (hook && (saved.id !== hook.id || saved.createdAt !== hook.createdAt))
    throw changed();
  const expected = (
    key: keyof HookPatch,
    previous: unknown,
    value: unknown,
  ) => {
    if (
      (Object.hasOwn(patch, key) || hook) &&
      !same(patch[key] ?? previous, value)
    )
      throw changed();
  };
  expected('name', hook?.name, saved.name);
  expected('description', hook?.description, saved.description);
  expected('enable_ssl_verification', hook?.verifyTls, saved.verifyTls);
  expected('branch_filter_strategy', hook?.strategy, saved.strategy);
  if (patch.branch_filter_strategy !== 'all_branches')
    expected('push_events_branch_filter', hook?.pattern, saved.pattern);
  for (const key of allEvents) {
    if (!hook && saved.events[key] && !patch[key]) throw changed();
    expected(key, hook?.events[key], saved.events[key]);
  }
  for (const key of logging)
    expected(key, hook?.logging[key], saved.logging[key]);
  await verifyDestination(saved, patch, hook);
}

async function verifyDestination(
  saved: Webhook,
  patch: HookPatch,
  hook?: Webhook,
) {
  const endpoint = patch.url ? await revision(patch.url) : hook?.destination;
  if (saved.destination !== endpoint) throw changed();
  if (
    (patch.token && saved.token !== true) ||
    (patch.signing_token && saved.signingToken !== true)
  )
    throw changed();
  if (
    (hook && !patch.token && saved.token !== hook.token) ||
    (hook && !patch.signing_token && saved.signingToken !== hook.signingToken)
  )
    throw changed();
  const template = patch.custom_webhook_template;
  if (
    saved.template !==
    (template === undefined
      ? hook?.template
      : template
        ? await revision(template)
        : undefined)
  )
    throw changed();
  for (const [key, target] of [
    ['custom_headers', 'headers'],
    ['url_variables', 'variables'],
  ] as const) {
    const added = patch[key]?.map((pair) => pair.key) ?? [];
    const existing = patch.url ? [] : (hook?.[target] ?? []);
    if (
      !same([...new Set([...existing, ...added])].sort(), saved[target] ?? [])
    )
      throw changed();
  }
}
