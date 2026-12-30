import { positive } from '../../merge-requests/approval-rules/contracts';
import type { PlanningScope } from '../planning/scope';
import {
  changed,
  type Dates,
  invalid,
  type Milestone,
  type MilestoneFields,
} from './contracts';

export const validTitle = (title: unknown): title is string =>
  typeof title === 'string' &&
  !!title &&
  title === title.trim() &&
  !/[\n\r\0]/.test(title);
export function validDate(date: unknown): date is string {
  if (date === '') return true;
  if (
    typeof date !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    date.startsWith('0000')
  )
    return false;
  const time = new Date(`${date}T00:00:00Z`);
  return (
    Number.isFinite(time.getTime()) && time.toISOString().slice(0, 10) === date
  );
}
export const validDates = ({ start, due }: Dates) =>
  validDate(start) && validDate(due) && (!start || !due || start <= due);
export function fields(value: MilestoneFields): MilestoneFields {
  if (
    !value ||
    !validTitle(value.title) ||
    typeof value.description !== 'string' ||
    value.description.includes('\0') ||
    !validDates(value)
  )
    throw invalid();
  const { title, description, start, due } = value;
  return { title, description, start, due };
}
export function parseMilestone(
  scope: PlanningScope,
  row: Record<string, unknown>,
): Milestone {
  if (
    !positive(row?.id) ||
    !positive(row.iid) ||
    (row.state !== 'active' && row.state !== 'closed') ||
    typeof row.updated_at !== 'string' ||
    !Number.isFinite(Date.parse(row.updated_at)) ||
    (row.expired != null && typeof row.expired !== 'boolean')
  )
    throw changed();
  const group = positive(row.group_id) ? row.group_id : undefined;
  const project = scope.kind === 'projects';
  if (
    group
      ? row.project_id != null
      : row.group_id != null || !project || row.project_id !== scope.id
  )
    throw changed();
  return {
    ...fields({
      title: row.title as string,
      description: (row.description ?? '') as string,
      start: (row.start_date ?? '') as string,
      due: (row.due_date ?? '') as string,
    }),
    id: row.id,
    iid: row.iid,
    own: project ? !group : group === scope.id,
    group,
    state: row.state,
    updated: row.updated_at,
    expired: row.expired === true,
  };
}
