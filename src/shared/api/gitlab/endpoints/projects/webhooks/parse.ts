import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import {
  alerts,
  changed,
  type Delivery,
  invalid,
  logging,
  positive,
  strategies,
  type Webhook,
  type WebhookScope,
} from './contracts';
import { hookEvents, matchEvent, validCode } from './events';

export async function revision(value: string) {
  const hash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}
const timestamp = (value: unknown) => {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T/.test(value) ||
    !Number.isFinite(Date.parse(value))
  )
    throw invalid();
  return new Date(value).toISOString();
};
function optionalString(value: unknown) {
  if (value == null) return '';
  if (typeof value !== 'string') throw invalid();
  return value;
}
function flag(value: unknown) {
  if (value === undefined) return;
  if (typeof value !== 'boolean') throw invalid();
  return value;
}
function keys(value: unknown) {
  if (value === undefined) return;
  if (!Array.isArray(value)) throw invalid();
  const result = value.map((item) => {
    if (
      typeof item?.key !== 'string' ||
      !item.key ||
      item.key.length > 255 ||
      /[\r\n\0]/.test(item.key)
    )
      throw invalid();
    return item.key as string;
  });
  if (new Set(result).size !== result.length) throw invalid();
  return result.sort();
}
const object = (value: unknown) => {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw invalid();
  return value as Record<string, unknown>;
};
// Never hand raw webhook URLs, bodies, or credentials to observable stores.
export async function parseHook(
  scope: WebhookScope,
  value: unknown,
): Promise<Webhook> {
  const raw = object(value);
  const group = scope.kind === 'groups';
  if (
    !positive(raw.id) ||
    raw[group ? 'group_id' : 'project_id'] !== scope.id ||
    raw[group ? 'project_id' : 'group_id'] != null
  )
    throw changed();
  const url = optionalString(raw.url);
  const endpoint = parseWebUrl(url);
  if (!endpoint?.hostname || typeof raw.enable_ssl_verification !== 'boolean')
    throw invalid();
  const events: Webhook['events'] = {};
  for (const key of hookEvents(scope.kind)) {
    const enabled = flag(raw[key]);
    if (enabled !== undefined) events[key] = enabled;
  }
  if (
    events.push_events === undefined ||
    events.merge_requests_events === undefined
  )
    throw invalid();
  const settings: Webhook['logging'] = {};
  for (const key of logging) {
    const enabled = flag(raw[key]);
    if (enabled !== undefined) settings[key] = enabled;
  }
  const pattern = optionalString(raw.push_events_branch_filter);
  const strategy = strategies.find(
    (item) => item === raw.branch_filter_strategy,
  );
  if (!strategy && raw.branch_filter_strategy != null) throw invalid();
  const template = optionalString(raw.custom_webhook_template);
  return {
    id: raw.id,
    origin: endpoint.origin,
    destination: await revision(url),
    createdAt: timestamp(raw.created_at),
    name: optionalString(raw.name),
    description: optionalString(raw.description),
    events,
    logging: settings,
    verifyTls: raw.enable_ssl_verification,
    pattern,
    strategy: strategy ?? (pattern ? 'wildcard' : 'all_branches'),
    token: flag(raw.token_present),
    signingToken: flag(raw.signing_token_present),
    template: template ? await revision(template) : undefined,
    variables: keys(raw.url_variables),
    headers: keys(raw.custom_headers),
    state: alerts.find((value) => value === raw.alert_status),
    disabledUntil: raw.disabled_until
      ? timestamp(raw.disabled_until)
      : undefined,
  };
}

// Request headers, payloads, receiver responses and delivery URLs are intentionally dropped here.
export function parseDelivery(value: unknown): Delivery {
  const raw = object(value);
  if (!positive(raw.id)) throw invalid();
  const status =
    typeof raw.response_status === 'number'
      ? String(raw.response_status)
      : raw.response_status;
  return {
    id: raw.id,
    createdAt: timestamp(raw.created_at),
    event: matchEvent(raw.trigger),
    status: validCode(status) ? Number(status) : undefined,
  };
}
