import { actionBound, observable, observableRef } from '@xmob/core';
import type {
  Logging,
  Webhook,
  WebhookScope,
} from '@/shared/api/gitlab/endpoints/projects/webhooks/contracts';
import {
  type HookFields,
  type HookPatch,
  initialFields,
  type Proposal,
} from '@/shared/api/gitlab/endpoints/projects/webhooks/edit/plan';
import {
  type Collection,
  WebhookSecrets,
} from '@/shared/api/gitlab/endpoints/projects/webhooks/edit/secrets';
import {
  type HookEvent,
  hookEvents,
} from '@/shared/api/gitlab/endpoints/projects/webhooks/events';
import { t } from '@/shared/lib/i18n';

export const tabs = ['destination', 'events', 'options'] as const;
export type Tab = (typeof tabs)[number];

export class WebhookDraft {
  readonly events: HookEvent[];
  @observableRef accessor fields: HookFields;
  @observable accessor dirty = false;
  @observable accessor tab: Tab = 'destination';
  @observableRef accessor headers: number[] = [];
  @observableRef accessor variables: number[] = [];
  private nextKey = 1;
  constructor(
    scope: WebhookScope,
    readonly initial?: Webhook,
  ) {
    this.fields = initialFields(initial);
    this.events = hookEvents(scope.kind).filter(
      (key) => !initial || initial.events[key] !== undefined,
    );
  }
  @actionBound set(fields: Partial<HookFields>) {
    this.fields = { ...this.fields, ...fields };
    this.dirty = true;
  }
  @actionBound select(tab: Tab) {
    this.tab = tab;
  }
  @actionBound touched() {
    this.dirty = true;
  }
  @actionBound toggle(key: HookEvent, value: boolean) {
    this.set({ events: { ...this.fields.events, [key]: value } });
  }
  @actionBound log(key: Logging, value: boolean) {
    this.set({ logs: { ...this.fields.logs, [key]: value } });
  }
  @actionBound add(collection: Collection) {
    const key = collection === 'custom_headers' ? 'headers' : 'variables';
    if (this[key].length >= 20) return;
    this[key] = [...this[key], this.nextKey++];
  }
  @actionBound remove(collection: Collection, index: number) {
    const key = collection === 'custom_headers' ? 'headers' : 'variables';
    this[key] = this[key].filter((value) => value !== index);
  }
  @actionBound clear() {
    this.headers = [];
    this.variables = [];
    this.tab = 'destination';
  }
  capture(form: HTMLFormElement) {
    const data = new FormData(form);
    const text = (name: string) => String(data.get(name) ?? '');
    const pairs = (collection: Collection, ids: number[]) =>
      ids
        .map((id) => ({
          key: text(`${collection}-key-${id}`),
          value: text(`${collection}-value-${id}`),
        }))
        .filter((pair) => pair.key || pair.value);
    const input = new WebhookSecrets();
    input.url = text('url');
    input.token = text('token');
    input.signingToken = text('signing_token');
    input.template = text('custom_webhook_template');
    input.headers = pairs('custom_headers', this.headers);
    input.variables = pairs('url_variables', this.variables);
    return input;
  }
}

export function fieldLabel(key: keyof HookPatch) {
  if (key === 'name' || key === 'description')
    return t(`resourceLabels.${key}`);
  return t(`hooks.${key}`);
}
export function fieldValue(
  key: keyof HookPatch,
  review: Proposal,
  fields: HookFields,
) {
  const state = (enabled?: boolean) =>
    t(enabled ? 'management.enabled' : 'hooks.disabled');
  switch (key) {
    case 'url':
      return review.origin;
    case 'name':
    case 'description':
      return fields[key] || t('hooks.noValue');
    case 'token':
    case 'signing_token':
      return t('hooks.configured');
    case 'custom_headers':
      return review.headers.join(', ');
    case 'url_variables':
      return review.variables.join(', ');
    case 'enable_ssl_verification':
      return state(fields.verifyTls);
    case 'custom_webhook_template':
      return t(fields.clearTemplate ? 'hooks.noValue' : 'hooks.configured');
    case 'push_events_branch_filter':
      return fields.pattern;
    case 'branch_filter_strategy':
      return t(`hooks.${fields.strategy}`);
    case 'log_successful_deliveries':
    case 'log_failed_deliveries':
      return state(fields.logs[key]);
    default:
      return state(fields.events[key]);
  }
}
