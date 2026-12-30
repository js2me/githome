import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  basePath,
  changed,
  denied,
  invalid,
  type Label,
  type LabelChange,
  type LabelFields,
  type LabelReport,
  type LabelScope,
  same,
} from './contracts';
import { edit, fields } from './normalize';

export function canSubscribe(scope: LabelScope, item: Label) {
  return (
    item.subscribed !== undefined && (item.own || scope.kind === 'projects')
  );
}
export function canPromote(
  scope: LabelScope,
  report: LabelReport,
  item: Label,
) {
  return (
    scope.kind === 'projects' &&
    item.own &&
    !item.locked &&
    report.access.manage &&
    report.access.parent?.promote === true
  );
}
function body(scope: LabelScope, next: LabelFields, item?: Label) {
  if (!item)
    return JSON.stringify({
      name: next.name,
      color: next.color,
      ...(next.description && { description: next.description }),
      ...(next.archived && { archived: true }),
      ...(next.priority !== null && { priority: next.priority }),
    });
  if (same(fields(item), next)) throw invalid();
  const renamed = next.name !== item.name;
  return JSON.stringify({
    ...(renamed && { new_name: next.name }),
    ...((next.color !== item.color ||
      (!renamed && scope.kind === 'projects')) && { color: next.color }),
    ...(next.description !== item.description && {
      description: next.description,
    }),
    ...(next.archived !== item.archived && { archived: next.archived }),
    ...(next.priority !== item.priority && { priority: next.priority }),
  });
}
export interface Request {
  method: 'POST' | 'PUT' | 'DELETE';
  path: string;
  body?: string;
}
export function prepare(
  scope: LabelScope,
  report: LabelReport,
  change: LabelChange,
): Request {
  const { access } = report;
  const item = report.items.find((row) => row.id === change.id);
  if (change.id !== undefined && !item) throw changed();
  const path = basePath(scope) + (item ? `/${item.id}` : '');
  if (change.type === 'save') {
    if (item ? !item.own || !access.manage : !access.create) throw denied();
    const next = edit(scope, report, change.fields, change.id);
    return {
      method: item ? 'PUT' : 'POST',
      path,
      body: body(scope, next, item),
    };
  }
  if (!item) throw invalid();
  if (change.type === 'subscribe') {
    if (!canSubscribe(scope, item)) throw denied();
    if (typeof change.value !== 'boolean' || change.value === item.subscribed)
      throw invalid();
    return {
      method: 'POST',
      path: `${path}/${change.value ? 'subscribe' : 'unsubscribe'}`,
    };
  }
  if (!item.own || !access.manage) throw denied();
  if (item.locked) throw new LocalizedError('resourceLabels.locked');
  if (change.confirmation !== item.name) throw invalid();
  if (change.type === 'delete') return { method: 'DELETE', path };
  if (change.type === 'promote' && canPromote(scope, report, item))
    return { method: 'PUT', path: `${path}/promote` };
  throw denied();
}
