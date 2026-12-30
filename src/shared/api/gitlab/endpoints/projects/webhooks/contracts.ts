import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { gitlabConnectionKey } from '../../../queries/core/keys';
import type { ResourceKind } from '../management';
import type { HookEvent } from './events';

export interface WebhookScope {
  connection: GitLabConnection;
  id: number;
  kind: ResourceKind;
  fullPath: string;
}
export interface WebhookAccess {
  key: string;
  actor: string;
  level?: number;
  admin: boolean;
  edit: boolean;
}
export const strategies = ['all_branches', 'wildcard', 'regex'] as const;
export type Strategy = (typeof strategies)[number];
export const logging = [
  'log_successful_deliveries',
  'log_failed_deliveries',
] as const;
export type Logging = (typeof logging)[number];
export const alerts = [
  'executable',
  'temporarily_disabled',
  'disabled',
] as const;
export interface Webhook {
  id: number;
  createdAt: string;
  origin: string;
  destination: string;
  name: string;
  description: string;
  strategy: Strategy;
  pattern: string;
  events: Partial<Record<HookEvent, boolean>>;
  logging: Partial<Record<Logging, boolean>>;
  verifyTls: boolean;
  token?: boolean;
  signingToken?: boolean;
  template?: string;
  variables?: string[];
  headers?: string[];
  state?: (typeof alerts)[number];
  disabledUntil?: string;
}
export interface WebhookReport {
  access: WebhookAccess;
  hooks: Webhook[];
}
export interface Delivery {
  id: number;
  createdAt: string;
  event?: HookEvent;
  status?: number;
}
export interface DeliveryPage {
  page: number;
  items: Delivery[];
  next?: number;
}
export type HookProblem =
  | 'changed'
  | 'denied'
  | 'failed'
  | 'limited'
  | 'uncertain'
  | 'invalid'
  | 'rejected'
  | 'duplicate'
  | 'noChanges'
  | 'badUrl'
  | 'badPattern'
  | 'badSecret'
  | 'missingEvents'
  | 'badKeys'
  | 'badTemplate'
  | 'unsafeTarget';
export class WebhookError extends Error {
  constructor(readonly reason: HookProblem) {
    super(reason);
    this.name = 'WebhookError';
  }
}
export const changed = () => new WebhookError('changed');
export const denied = () => new WebhookError('denied');
export const invalid = () => new WebhookError('invalid');
export const uncertain = () => new WebhookError('uncertain');
export function positive(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}
export function pathOf(scope: WebhookScope, id?: number) {
  if (
    !['groups', 'projects'].includes(scope.kind) ||
    !positive(scope.id) ||
    !scope.fullPath ||
    (scope.connection.provider && scope.connection.provider !== 'gitlab') ||
    (id !== undefined && !positive(id))
  )
    throw changed();
  return (
    '/' +
    scope.kind +
    '/' +
    scope.id +
    '/hooks' +
    (id === undefined ? '' : `/${id}`)
  );
}
export const identity = (scope: WebhookScope) =>
  JSON.stringify([
    ...gitlabConnectionKey(scope.connection),
    pathOf(scope),
    scope.fullPath,
  ]);
export const confirmation = (scope: WebhookScope, hook: Webhook) =>
  `${scope.fullPath}#${hook.id}`;
export const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
