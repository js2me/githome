import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { ResourceKind } from '../management';

export const checks = [
  'deny_delete_tag',
  'member_check',
  'prevent_secrets',
] as const;
export const restricted = [
  'commit_committer_check',
  'commit_committer_name_check',
  'reject_unsigned_commits',
  'reject_non_dco_commits',
] as const;
export const patterns = [
  'commit_message_regex',
  'commit_message_negative_regex',
  'branch_name_regex',
  'author_email_regex',
  'file_name_regex',
] as const;
export const fields = [
  ...checks,
  ...restricted,
  ...patterns,
  'max_file_size',
] as const;
export type Pattern = (typeof patterns)[number];
export type Check = (typeof checks)[number] | (typeof restricted)[number];
export type Field = (typeof fields)[number];
export type Patch = Partial<Record<Field, boolean | number | string>>;
export interface PushScope {
  connection: GitLabConnection;
  kind: ResourceKind;
  id: number;
  fullPath: string;
}
export interface Access {
  key: string;
  actor: string;
  admin: boolean;
  level: number;
  extra: Check[];
}
export interface PushRule {
  id: number;
  createdAt: string;
  values: Partial<Record<Field, boolean | number | string | null>>;
  unknown: boolean;
}
export interface PushReport {
  access: Access;
  rule?: PushRule;
}
export type PushChange =
  | { type: 'create' | 'edit'; patch: Patch; confirmed: boolean }
  | { type: 'delete'; confirmation: string };

export const denied = () => new LocalizedError('pushRules.denied');
export const changed = () => new LocalizedError('pushRules.changed');
export const uncertain = () => new LocalizedError('pushRules.uncertain');
export function validId(id: unknown): id is number {
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0;
}
export function pathFor(scope: PushScope) {
  if (
    !validId(scope.id) ||
    !scope.fullPath ||
    (scope.kind !== 'groups' && scope.kind !== 'projects') ||
    (scope.connection.provider && scope.connection.provider !== 'gitlab')
  )
    throw denied();
  return `/${scope.kind}/${scope.id}/push_rule`;
}
export function keyFor(scope: PushScope) {
  const { connection } = scope;
  return JSON.stringify([
    connection.id,
    connection.gitlabUrl,
    connection.credentialsRevision,
    pathFor(scope),
    scope.fullPath,
  ]);
}
export function canEditField(report: PushReport, key: Field) {
  if (
    report.rule?.unknown ||
    (report.rule && !Object.hasOwn(report.rule.values, key))
  )
    return false;
  const extra = restricted.find((item) => item === key);
  return !extra || report.access.extra.includes(extra);
}
export function canDelete(report: PushReport) {
  return !!report.rule && fields.every((key) => canEditField(report, key));
}
export function isPattern(key: Field): key is Pattern {
  return patterns.some((item) => item === key);
}
export function maxLength(key: Pattern) {
  // GitLab 19.7 PushRuleable stores the negative commit pattern separately.
  return key === 'commit_message_negative_regex' ? 2047 : 511;
}
export function validSize(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 2_147_483_647
  );
}
export function validField(key: Field, value: unknown) {
  if (key === 'max_file_size') return validSize(value);
  if (isPattern(key))
    return (
      typeof value === 'string' &&
      !value.includes('\0') &&
      Array.from(value).length <= maxLength(key)
    );
  return typeof value === 'boolean';
}
export function parseRule(
  scope: PushScope,
  input: unknown,
): PushRule | undefined {
  const project = scope.kind === 'projects';
  // GitLab returns the four bytes null for a project with no rule. A group
  // uses a separate 404 response, handled in read.ts.
  if (project && (input === null || input === 'null')) return;
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw changed();
  const data = input as Record<string, unknown>;
  if (
    !validId(data.id) ||
    typeof data.created_at !== 'string' ||
    !Number.isFinite(Date.parse(data.created_at)) ||
    (project && data.project_id !== scope.id) ||
    (!project && 'group_id' in data && data.group_id !== scope.id)
  )
    throw changed();
  const known = new Set<string>([
    ...fields,
    'id',
    'created_at',
    project ? 'project_id' : 'group_id',
  ]);
  const unknown = Object.keys(data).some((key) => !known.has(key));
  const values: PushRule['values'] = {};
  for (const key of fields) {
    const value = data[key];
    const optional = restricted.some((item) => item === key);
    if (optional && !Object.hasOwn(data, key)) continue;
    if (value === null && (optional || isPattern(key))) values[key] = null;
    else if (validField(key, value))
      values[key] = value as boolean | number | string;
    else throw changed();
  }
  return { id: data.id, createdAt: data.created_at, values, unknown };
}
export function effective(key: Field, value: unknown) {
  return value ?? (key === 'max_file_size' ? 0 : isPattern(key) ? '' : false);
}
export function checkChange(
  scope: PushScope,
  report: PushReport,
  change: PushChange,
) {
  if (report.access.key !== keyFor(scope) || report.rule?.unknown)
    throw denied();
  if (change.type === 'delete') {
    if (
      Object.keys(change).some(
        (key) => key !== 'type' && key !== 'confirmation',
      ) ||
      !canDelete(report) ||
      change.confirmation !== scope.fullPath
    )
      throw denied();
    return;
  }
  if (
    (change.type !== 'edit' && change.type !== 'create') ||
    change.confirmed !== true ||
    (change.type === 'create') !== !report.rule ||
    !change.patch ||
    typeof change.patch !== 'object' ||
    Array.isArray(change.patch) ||
    Object.keys(change).some(
      (key) => !['type', 'confirmed', 'patch'].includes(key),
    ) ||
    !Object.keys(change.patch).length
  )
    throw changed();
  for (const [key, value] of Object.entries(change.patch)) {
    const field = fields.find((item) => item === key);
    if (!field || !canEditField(report, field) || !validField(field, value))
      throw denied();
    if (report.rule && effective(field, report.rule.values[field]) === value)
      throw changed();
  }
}
