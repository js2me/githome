import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { ResourceKind } from '../management';

export const levels = [
  'global',
  'watch',
  'participating',
  'mention',
  'disabled',
  'custom',
] as const;
export type Level = (typeof levels)[number];
// The EE model adds group epics, project approvals and service-account
// pipelines. The server's scoped response is authoritative for availability.
export const categories = [
  'requests',
  'pipelines',
  'issues',
  'activity',
] as const;
export const eventsByCategory = {
  requests: [
    'new_merge_request',
    'push_to_merge_request',
    'approver',
    'change_reviewer_merge_request',
    'reassign_merge_request',
    'merge_when_pipeline_succeeds',
    'merge_merge_request',
    'close_merge_request',
    'reopen_merge_request',
  ],
  pipelines: [
    'failed_pipeline',
    'fixed_pipeline',
    'success_pipeline',
    'service_account_failed_pipeline',
    'service_account_fixed_pipeline',
    'service_account_success_pipeline',
  ],
  issues: [
    'new_issue',
    'issue_due',
    'reassign_issue',
    'close_issue',
    'reopen_issue',
    'new_epic',
  ],
  activity: ['new_note', 'new_release', 'moved_project'],
} as const;
export const eventNames = categories.flatMap((key) => [
  ...eventsByCategory[key],
]);
export type EventName =
  (typeof eventsByCategory)[(typeof categories)[number]][number];
export type EventPatch = Partial<Record<EventName, boolean>>;
export type EventStates = Partial<Record<EventName, boolean | null>>;
export interface EmailScope {
  connection: GitLabConnection;
  kind: ResourceKind;
  id: number;
  fullPath: string;
  personal?: boolean;
  muted?: boolean;
}
export interface Preferences {
  level: Level;
  events: EventStates;
  hasHidden: boolean;
}
export interface Ancestor {
  id: number;
  fullPath: string;
}
export interface EmailAccess {
  key: string;
  actor: string;
  muted: boolean;
  parents: Ancestor[];
  complete: boolean;
}
export interface EmailReport {
  access: EmailAccess;
  preferences: Preferences;
}
export type Inheritance =
  | { kind: 'unknown' | 'account' }
  | { kind: 'group'; path: string; level: Exclude<Level, 'global'> };
export type EmailChange = { level: Level } | { events: EventPatch };

export const denied = () => new LocalizedError('gitlabEmail.denied');
export const invalid = () => new LocalizedError('gitlabEmail.invalid');
export const changed = () => new LocalizedError('gitlabEmail.changed');
export const uncertain = () => new LocalizedError('gitlabEmail.uncertain');
export const limited = () => new LocalizedError('gitlabEmail.limited');
export function validId(id: unknown): id is number {
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0;
}
export function scopedPath(resource: Pick<EmailScope, 'kind' | 'id'>) {
  if (
    !validId(resource.id) ||
    (resource.kind !== 'projects' && resource.kind !== 'groups')
  )
    throw denied();
  return `/api/v4/${resource.kind}/${resource.id}/notification_settings`;
}
export function keyFor(scope: EmailScope) {
  const { connection } = scope;
  if (
    (connection.provider && connection.provider !== 'gitlab') ||
    !scope.fullPath ||
    scope.fullPath
      .split('/')
      .some((item) => !item || item === '.' || item === '..')
  )
    throw denied();
  return JSON.stringify([
    connection.id,
    connection.gitlabUrl,
    connection.credentialsRevision,
    scopedPath(scope),
    scope.fullPath,
  ]);
}
export function isLevel(value: unknown): value is Level {
  return levels.some((level) => level === value);
}
export function supported(kind: ResourceKind, key: string): key is EventName {
  return (
    eventNames.some((item) => item === key) &&
    !(key === 'approver' && kind === 'groups') &&
    !(key === 'new_epic' && kind === 'projects')
  );
}
export function parsePreferences(
  kind: ResourceKind,
  input: unknown,
): Preferences {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw invalid();
  const { level, events } = input as Record<string, unknown>;
  if (!isLevel(level)) throw invalid();
  const result: Preferences = { level, events: {}, hasHidden: false };
  if (level !== 'custom') return result;
  if (!events || typeof events !== 'object' || Array.isArray(events))
    throw invalid();
  // Never retain unknown event names, details or notification addresses.
  for (const [key, value] of Object.entries(events).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    if (supported(kind, key) && (value === null || typeof value === 'boolean'))
      result.events[key] = value;
    else result.hasHidden = true;
  }
  return result;
}

export function prepare(
  scope: EmailScope,
  report: EmailReport,
  change: EmailChange,
) {
  if (report.access.key !== keyFor(scope) || Object.keys(change).length !== 1)
    throw changed();
  const current = report.preferences;
  if ('level' in change) {
    if (!Object.hasOwn(change, 'level')) throw changed();
    // GitLab doesn't disclose the saved event list until Custom is enabled.
    if (!isLevel(change.level) || current.level === change.level)
      throw changed();
    return { level: change.level };
  }
  if (
    current.level !== 'custom' ||
    !Object.hasOwn(change, 'events') ||
    !change.events ||
    typeof change.events !== 'object' ||
    Array.isArray(change.events)
  )
    throw denied();
  const patch: EventPatch = {};
  for (const [key, value] of Object.entries(change.events)) {
    if (
      !supported(scope.kind, key) ||
      !Object.hasOwn(current.events, key) ||
      typeof value !== 'boolean'
    )
      throw denied();
    if (value === current.events[key]) throw changed();
    patch[key] = value;
  }
  if (!Object.keys(patch).length) throw changed();
  return patch;
}
