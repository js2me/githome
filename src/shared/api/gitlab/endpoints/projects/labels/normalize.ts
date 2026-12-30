import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { count, positive } from '../../merge-requests/approval-rules/contracts';
import {
  changed,
  invalid,
  type Label,
  type LabelFields,
  type LabelReport,
  type LabelScope,
} from './contracts';

export function validColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value);
}
export function validName(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    !!value &&
    value === value.trim() &&
    !/[\r\n\0]/.test(value)
  );
}
export function fields(input: LabelFields): LabelFields {
  if (
    !input ||
    !validName(input.name) ||
    !validColor(input.color) ||
    typeof input.description !== 'string' ||
    input.description.includes('\0') ||
    typeof input.archived !== 'boolean' ||
    !(input.priority === null || count(input.priority))
  )
    throw invalid();
  return {
    name: input.name,
    color: input.color.toLowerCase(),
    description: input.description,
    archived: input.archived,
    priority: input.priority,
  };
}
export function edit(
  scope: LabelScope,
  report: LabelReport,
  input: LabelFields,
  id?: number,
) {
  const next = fields(input);
  if (next.priority !== null && (scope.kind === 'groups' || next.archived))
    throw invalid();
  if (
    report.items.some(
      (item) => item.own && item.id !== id && next.name === item.name,
    )
  )
    throw new LocalizedError('resourceLabels.duplicate');
  return next;
}
export function parseLabel(
  scope: LabelScope,
  raw: Record<string, unknown>,
  own: boolean,
): Label {
  if (
    !positive(raw.id) ||
    (raw.description != null && typeof raw.description !== 'string')
  )
    throw changed();
  const project = scope.kind === 'projects';
  if (
    project
      ? raw.is_project_label !== own ||
        raw.priority === undefined ||
        (raw.project_id != null && (!own || raw.project_id !== scope.id))
      : raw.is_project_label === true ||
        (own && raw.group_id != null && raw.group_id !== scope.id)
  )
    throw changed();
  const values = fields({
    name: raw.name as string,
    color: raw.color as string,
    description: raw.description ?? '',
    archived: raw.archived as boolean,
    priority: project ? (raw.priority as number | null) : null,
  });
  return {
    ...values,
    id: raw.id,
    own,
    subscribed:
      typeof raw.subscribed === 'boolean' ? raw.subscribed : undefined,
    locked:
      typeof raw.lock_on_merge === 'boolean' ? raw.lock_on_merge : undefined,
    issues: count(raw.open_issues_count) ? raw.open_issues_count : undefined,
    closed: count(raw.closed_issues_count)
      ? raw.closed_issues_count
      : undefined,
    merges: count(raw.open_merge_requests_count)
      ? raw.open_merge_requests_count
      : undefined,
  };
}
export function revision(item: Label | undefined) {
  return (
    item && [item.id, fields(item), item.own, item.subscribed, item.locked]
  );
}
