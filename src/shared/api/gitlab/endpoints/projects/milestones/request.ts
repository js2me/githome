import type { PlanningScope } from '../planning/scope';
import {
  basePath,
  changed,
  denied,
  duplicate,
  invalid,
  type Milestone,
  type MilestoneChange,
  type MilestoneFields,
  type MilestoneReport,
  same,
} from './contracts';
import { fields } from './normalize';

export interface Request {
  method: 'POST' | 'PUT' | 'DELETE';
  path: string;
  body?: string;
  uniqueTitle?: string;
}
function changes(next: MilestoneFields, item?: Milestone) {
  if (item && same(fields(item), next)) throw invalid();
  return JSON.stringify({
    ...(next.title !== item?.title && { title: next.title }),
    ...(next.description !== (item?.description ?? '') && {
      description: next.description,
    }),
    ...(next.start !== (item?.start ?? '') && {
      start_date: next.start || null,
    }),
    ...(next.due !== (item?.due ?? '') && { due_date: next.due || null }),
  });
}
export function canPromote(
  scope: PlanningScope,
  report: MilestoneReport,
  item: Milestone,
) {
  return (
    scope.kind === 'projects' &&
    item.own &&
    report.access.manage &&
    report.access.parent?.promote === true
  );
}
export function prepare(
  scope: PlanningScope,
  report: MilestoneReport,
  change: MilestoneChange,
): Request {
  const item = report.items.find((entry) => entry.id === change.id);
  if (change.id !== undefined && !item) throw changed();
  if (item ? !item.own || !report.access.manage : !report.access.create)
    throw denied();
  const path = basePath(scope) + (item ? `/${item.id}` : '');
  if (change.type === 'save') {
    const next = fields(change.fields);
    const uniqueTitle = item?.title !== next.title ? next.title : undefined;
    if (
      uniqueTitle &&
      report.items.some((entry) => entry.title === uniqueTitle)
    )
      throw duplicate();
    return {
      method: item ? 'PUT' : 'POST',
      path,
      body: changes(next, item),
      uniqueTitle,
    };
  }
  if (!item || change.confirmation !== item.title) throw invalid();
  if (change.type === 'delete') return { method: 'DELETE', path };
  if (change.type === 'promote') {
    if (!canPromote(scope, report, item)) throw denied();
    return { method: 'POST', path: `${path}/promote` };
  }
  if (change.type !== (item.state === 'active' ? 'close' : 'activate'))
    throw invalid();
  return {
    method: 'PUT',
    path,
    body: JSON.stringify({ state_event: change.type }),
  };
}
