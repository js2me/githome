import { type Webhook, WebhookError } from '../contracts';

export type Collection = 'custom_headers' | 'url_variables';
export type Pair = { key: string; value: string };
export const validKey = (key: string) =>
  key.length <= 255 && /^[A-Za-z]+\d*(?:[._-][A-Za-z0-9]+)*$/.test(key);

function validatePairs(
  pairs: Pair[],
  kind: Collection,
  existing: string[] = [],
) {
  const used = new Set<string>();
  const names = new Set(existing);
  for (const { key, value } of pairs) {
    const normalized = kind === 'custom_headers' ? key.toLowerCase() : key;
    if (
      !validKey(key) ||
      used.has(normalized) ||
      !value ||
      value.length > 2048 ||
      value !== value.trim() ||
      /[\0\n\r]|%0[ad]|%5c[nr]|\\[nr]/i.test(value) ||
      (kind === 'custom_headers' &&
        existing.some(
          (item) => item !== key && item.toLowerCase() === normalized,
        ))
    )
      throw new WebhookError('badKeys');
    used.add(normalized);
    names.add(key);
  }
  if (names.size > 20) throw new WebhookError('badKeys');
}

export class WebhookSecrets {
  url = '';
  token = '';
  signingToken = '';
  template = '';
  headers: Pair[] = [];
  variables: Pair[] = [];
  clear() {
    this.url = this.token = this.signingToken = this.template = '';
    for (const pair of [...this.headers, ...this.variables]) pair.value = '';
    this.headers = [];
    this.variables = [];
  }
  toJSON() {
    return undefined;
  }
}

export function newEndpoint(value: string, variables: Pair[]) {
  if (
    value.length > 8192 ||
    !/^https?:\/\/[^/\s]/i.test(value) ||
    /[\s\\#]/.test(value)
  )
    throw new WebhookError('badUrl');
  const url = URL.parse(value);
  if (!url?.hostname || url.username || url.password || /[{}]/.test(url.host))
    throw new WebhookError('badUrl');
  validatePairs(variables, 'url_variables');
  const placeholders = new Set(
    [...value.matchAll(/\{([^{}]+)\}/g)].map((match) => match[1]),
  );
  if (
    /[{}]/.test(value.replace(/\{[^{}]+\}/g, '')) ||
    variables.length !== placeholders.size ||
    !variables.every((pair) => placeholders.has(pair.key))
  )
    throw new WebhookError('badKeys');
  return url.origin;
}

export function validateSecrets(input: WebhookSecrets, hook?: Webhook) {
  if (
    input.token &&
    (input.token !== input.token.trim() ||
      input.token.length > 8192 ||
      /[\r\n\0]/.test(input.token))
  )
    throw new WebhookError('badSecret');
  if (input.signingToken) {
    const value = input.signingToken.slice(6);
    if (
      !/^whsec_[A-Za-z0-9+/]{43}=$/.test(input.signingToken) ||
      btoa(atob(value)) !== value
    )
      throw new WebhookError('badSecret');
  }
  validatePairs(input.headers, 'custom_headers', hook?.headers);
  validatePairs(input.variables, 'url_variables', hook?.variables);
  if (
    input.template &&
    (new TextEncoder().encode(input.template).length > 4096 ||
      !input.template.trim())
  )
    throw new WebhookError('badTemplate');
}
